import express from "express";
import { randomBytes, createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Express, Request, Response, RequestHandler } from "express";
import { InputError } from "./charts.ts";

const random = () => randomBytes(32).toString("base64url");
const callback = "/api/account/github/callback";
export function githubLogin(
  app: Express,
  db: DatabaseSync,
  limit: RequestHandler,
  captcha: (value: unknown) => Promise<void>,
  closed: () => boolean,
  login: (
    req: Request,
    res: Response,
    id: string,
    name: string,
    create?: () => void,
    redirect?: boolean,
  ) => void,
) {
  const {
    GITHUB_CLIENT_ID: client_id,
    GITHUB_CLIENT_SECRET: client_secret,
    OAUTH_ORIGIN: origin,
  } = process.env;
  if (!client_id || !client_secret || !origin) return;
  const redirect_uri = origin.replace(/\/$/, "") + callback;
  const cookie = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https:"),
    path: callback,
  };
  const pending = new Map<
    string,
    { browser: string; verifier: string; expires: number }
  >();
  app.post(
    "/api/account/github/start",
    limit,
    express.json({ limit: "4kb" }),
    async (req, res) => {
      await captcha(req.body?.captcha);
      for (const [key, item] of pending)
        if (item.expires <= Date.now()) pending.delete(key);
      if (pending.size >= 4096)
        throw new InputError("登录请求繁忙，请稍后重试", 503);
      const state = random(),
        browser = random(),
        verifier = random();
      pending.set(state, { browser, verifier, expires: Date.now() + 600000 });
      res.cookie("quartz_github", browser, { ...cookie, maxAge: 600000 });
      const params = new URLSearchParams({
        client_id,
        redirect_uri,
        state,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      });
      res.json({ url: "https://github.com/login/oauth/authorize?" + params });
    },
  );
  app.get(callback, async (req, res) => {
    const { state, code } = req.query;
    const flow = typeof state === "string" ? pending.get(state) : undefined;
    const fail = (reason: string) => res.redirect("/#login?github=" + reason);
    if (
      !flow ||
      !req.headers.cookie
        ?.split(/;\s*/)
        .includes("quartz_github=" + flow.browser)
    )
      return fail("expired");
    pending.delete(String(state));
    res.clearCookie("quartz_github", cookie);
    if (flow.expires <= Date.now()) return fail("expired");
    if (typeof code !== "string" || !code) return fail("cancelled");
    try {
      const token = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: { Accept: "application/json" },
        body: new URLSearchParams({
          client_id,
          client_secret,
          code,
          redirect_uri,
          code_verifier: flow.verifier,
        }),
      });
      if (!token.ok) return fail("failed");
      const { access_token } = await token.json();
      if (typeof access_token !== "string" || !access_token)
        return fail("failed");
      const profile = await fetch("https://api.github.com/user", {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: "Bearer " + access_token,
          "User-Agent": "Quartz",
          Accept: "application/vnd.github+json",
        },
      });
      if (!profile.ok) return fail("failed");
      const user = await profile.json();
      if (
        !Number.isSafeInteger(user.id) ||
        user.id <= 0 ||
        typeof user.login !== "string" ||
        !/^[-a-z0-9]+$/i.test(user.login)
      )
        return fail("failed");
      const row = db
        .prepare(
          "SELECT id,name FROM accounts JOIN github_identity ON account=id WHERE github=?",
        )
        .get(user.id);
      if (row)
        return login(
          req,
          res,
          String(row.id),
          String(row.name),
          undefined,
          true,
        );
      if (closed()) return fail("closed");
      const id = randomBytes(32).toString("hex");
      let name = "gh_" + user.login.slice(0, 21);
      if (db.prepare("SELECT 1 FROM accounts WHERE name=?").get(name))
        name = name.slice(0, 15) + "_" + id.slice(0, 8);
      login(
        req,
        res,
        id,
        name,
        () => {
          // Empty hash disables password login until a fresh GitHub session sets one.
          db.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(
            id,
            name,
            random(),
            Buffer.alloc(0),
          );
          db.prepare("INSERT INTO member(id) VALUES(?)").run(id);
          db.prepare("INSERT INTO github_identity VALUES(?,?)").run(
            id,
            user.id,
          );
        },
        true,
      );
    } catch {
      return fail("failed");
    }
  });
}
