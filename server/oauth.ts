import * as oauth from "oauth4webapi";
import type { Express, Request, Response, RequestHandler } from "express";
import { InputError } from "./charts.ts";
import { queryDf, queryLx } from "./services.ts";
type Site = "lxns" | "df";
const providers = {
  lxns: {
    issuer: "https://maimai.lxns.net",
    token_endpoint: "https://maimai.lxns.net/api/v0/oauth/token",
    read: "read_player",
    write: "write_player",
    prefix: "LXNS",
  },
  df: {
    issuer: "https://auth.diving-fish.com",
    token_endpoint: "https://auth.diving-fish.com/oauth/token",
    read: "prober.records.read",
    write: "prober.records.write",
    prefix: "DF",
  },
};
type Flow = {
  state: string;
  verifier: string;
  until: number;
  write: boolean;
  used?: boolean;
};
type Grant = {
  access: string;
  refresh?: string;
  write: boolean;
  expires: number;
  until: number;
  account: string;
  id: string;
  updating?: Promise<string>;
};
const hour = 3600000;
function config(site: Site) {
  const provider = providers[site];
  const origin = process.env.OAUTH_ORIGIN;
  const client_id = process.env[provider.prefix + "_CLIENT_ID"];
  const secret = process.env[provider.prefix + "_CLIENT_SECRET"];
  if (!origin || !client_id || !URL.canParse(origin)) return;
  const url = new URL(origin);
  if (
    url.origin !== origin.replace(/\/$/, "") ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    return;
  return {
    provider,
    client: { client_id },
    auth: secret ? oauth.ClientSecretPost(secret) : oauth.None(),
    redirect: url.origin + "/api/oauth/" + site + "/callback",
  };
}
function siteOf(req: Request): Site {
  const id = req.params.site;
  if (id !== "lxns" && id !== "df")
    throw new InputError("未知的授权服务。", 404);
  return id;
}
export function registerOAuth(
  app: Express,
  owner: (req: Request, res: Response) => string,
  limit: RequestHandler,
) {
  const flows = new Map<string, Flow>(),
    grants = new Map<string, Grant>();
  const sweep = () => {
    for (const entries of [flows, grants])
      for (const [k, v] of entries)
        if (v.until <= Date.now()) entries.delete(k);
  };
  setInterval(sweep, 60000).unref();
  const active = (key: string) => {
    const g = grants.get(key);
    if (
      g &&
      (g.until <= Date.now() || (g.expires <= Date.now() && !g.refresh))
    ) {
      grants.delete(key);
      return;
    }
    return g;
  };
  app.get("/api/oauth/status", (req, res) => {
    const user = owner(req, res);
    const state = (s: Site) => {
      const g = active(user + s);
      return {
        enabled: !!config(s),
        account: g?.account,
        write: !!g?.write,
        connection: g?.id,
      };
    };
    res.json({ lxns: state("lxns"), df: state("df") });
  });
  app.post("/api/oauth/:site/start", limit, async (req, res) => {
    const site = siteOf(req),
      c = config(site);
    if (!c) throw new InputError("此站尚未配置 OAuth 应用。", 503);
    if (req.get("origin") && req.get("origin") !== new URL(c.redirect).origin)
      throw new InputError("请从已登记的站点地址发起授权。", 403);
    const key = owner(req, res) + site;
    const write = req.query.access === "write",
      verifier = oauth.generateRandomCodeVerifier(),
      state = oauth.generateRandomState();
    const url = new URL("/oauth/authorize", c.provider.issuer);
    url.search = new URLSearchParams({
      client_id: c.client.client_id,
      response_type: "code",
      redirect_uri: c.redirect,
      scope: write ? c.provider.read + " " + c.provider.write : c.provider.read,
      state,
      code_challenge_method: "S256",
      code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    }).toString();
    flows.set(key, { state, verifier, write, until: Date.now() + 600000 });
    res.json({ url: url.href });
  });
  app.get("/api/oauth/:site/callback", limit, async (req, res) => {
    const site = siteOf(req),
      c = config(site),
      key = owner(req, res) + site,
      f = flows.get(key);
    const finish = (status: string) =>
      res.redirect(303, "/#overview?auth=" + site + "&result=" + status);
    if (
      !c ||
      !f ||
      f.used ||
      f.until < Date.now() ||
      f.state !== req.query.state
    )
      return finish("invalid");
    const params = new URL(req.originalUrl, c.redirect).searchParams;
    if (params.getAll("state").length !== 1) return finish("invalid");
    try {
      f.used = true;
      const response = oauth.validateAuthResponse(
        c.provider,
        c.client,
        params,
        f.state,
      );
      const reply = await oauth.authorizationCodeGrantRequest(
        c.provider,
        c.client,
        c.auth,
        response,
        c.redirect,
        f.verifier,
        { signal: AbortSignal.timeout(15000) },
      );
      const t = await oauth.processAuthorizationCodeResponse(
        c.provider,
        c.client,
        reply,
      );
      const scopes = t.scope?.split(/\s+/);
      if (
        scopes &&
        (!scopes.includes(c.provider.read) ||
          (f.write && !scopes.includes(c.provider.write)))
      )
        return finish("scope");
      const profile =
        site === "lxns"
          ? await queryLx("", t.access_token, true)
          : await queryDf("", t.access_token, false, true);
      if (flows.get(key) !== f || f.until < Date.now())
        return finish("invalid");
      grants.set(key, {
        id: oauth.generateRandomState(),
        access: t.access_token,
        refresh: t.refresh_token,
        account: profile.name,
        write: f.write,
        expires: Date.now() + (t.expires_in ?? 900) * 1000,
        until: Date.now() + 12 * hour,
      });
      return finish(f.write ? "write" : "read");
    } catch {
      return finish(params.has("error") ? "denied" : "failed");
    } finally {
      if (flows.get(key) === f) flows.delete(key);
    }
  });
  app.delete("/api/oauth/:site", limit, (req, res) => {
    const k = owner(req, res) + siteOf(req);
    flows.delete(k);
    grants.delete(k);
    res.json({ ok: true });
  });
  return async function access(site: Site, user: string, connection?: string) {
    const key = user + site,
      g = active(key),
      c = config(site);
    if (!g || !c) throw new InputError("请重新授权该查分器。", 401);
    if (connection !== undefined && (!g.write || g.id !== connection))
      throw new InputError("上传账号或权限已更改，请重新核对。", 403);
    if (g.expires > Date.now() + 30000 || !g.refresh) return g.access;
    if (!g.updating) {
      const refresh = g.refresh;
      g.updating = (async () => {
        try {
          const reply = await oauth.refreshTokenGrantRequest(
            c.provider,
            c.client,
            c.auth,
            refresh,
            { signal: AbortSignal.timeout(15000) },
          );
          const t = await oauth.processRefreshTokenResponse(
            c.provider,
            c.client,
            reply,
          );
          if (
            grants.get(key) !== g ||
            (t.scope &&
              (!t.scope.split(" ").includes(c.provider.read) ||
                (g.write && !t.scope.split(" ").includes(c.provider.write))))
          )
            throw Error();
          g.access = t.access_token;
          g.refresh = t.refresh_token ?? refresh;
          g.expires = Date.now() + (t.expires_in ?? 900) * 1000;
          return g.access;
        } catch {
          if (grants.get(key) === g) grants.delete(key);
          throw new InputError("授权已失效，请重新连接。", 401);
        } finally {
          g.updating = undefined;
        }
      })();
    }
    return g.updating;
  };
}
