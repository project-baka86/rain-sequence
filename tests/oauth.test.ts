import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { registerOAuth } from "../server/oauth.ts";
import { calculatePKCECodeChallenge } from "oauth4webapi";
test("OAuth connections, PKCE, scope checks and refresh", async (t) => {
  const app = express();
  const access = registerOAuth(
    app,
    (r) => r.get("x-user") || "a",
    (_r, _s, next) => next(),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const root =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port;
  Object.assign(process.env, {
    OAUTH_ORIGIN: root,
    LXNS_CLIENT_ID: "test",
    DF_CLIENT_ID: "test",
  });
  const send = globalThis.fetch;
  let scope = "",
    challenge = "",
    refresh = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string | URL, opts: RequestInit) => {
      if (String(url).endsWith("/token")) {
        const form = new URLSearchParams(String(opts.body));
        const renewed = form.get("grant_type") === "refresh_token";
        if (renewed) refresh++;
        else
          challenge = await calculatePKCECodeChallenge(
            form.get("code_verifier")!,
          );
        return Response.json({
          scope,
          access_token: renewed ? "renewed-key" : "test-key",
          token_type: "Bearer",
          refresh_token: "refresh-key",
          expires_in: renewed ? 600 : 20,
        });
      }
      assert.equal(
        new Headers(opts.headers).get("authorization"),
        "Bearer test-key",
      );
      const player = {
        name: "test",
        nickname: "test",
        friend_code: 123,
        records: [],
      };
      return Response.json(
        String(url).endsWith("/records")
          ? player
          : {
              success: true,
              data: String(url).endsWith("/scores") ? [] : player,
            },
      );
    },
  );
  const call = (path: string, method = "GET", user = "a") =>
    send(root + "/api/oauth/" + path, {
      method,
      headers: { "x-user": user },
      redirect: "manual",
    });
  for (const [site, read, write] of [
    ["lxns", "read_player", "write_player"],
    ["df", "prober.records.read", "prober.records.write"],
  ] as const) {
    for (const mode of ["read", "write", "insufficient"]) {
      const url = new URL(
        (
          await (
            await call(
              site + "/start?access=" + (mode === "read" ? "read" : "write"),
              "POST",
            )
          ).json()
        ).url,
      );
      assert.equal(url.searchParams.get("code_challenge_method"), "S256");
      assert.equal(
        url.searchParams.get("scope"),
        mode === "read" ? read : read + " " + write,
      );
      scope = mode === "write" ? read + " " + write : read;
      const path =
        site + "/callback?code=demo&state=" + url.searchParams.get("state");
      const result = async (path: string, user = "a") =>
        (await call(path, "GET", user)).headers
          .get("location")!
          .split("=")
          .at(-1);
      assert.equal(await result(path, "b"), "invalid");
      assert.equal(await result(path + "0"), "invalid");
      assert.equal(
        await result(path),
        mode === "insufficient" ? "scope" : mode,
      );
      assert.equal(challenge, url.searchParams.get("code_challenge"));
      assert.equal(await result(path), "invalid");
      if (mode === "insufficient") {
        await assert.rejects(access(site, "a"));
        continue;
      }
      const status = await (await call("status")).json();
      assert.doesNotMatch(JSON.stringify(status), /-key/);
      const id = status[site].connection;
      assert.equal(status[site].account, "test");
      await assert.rejects(access(site, "a", "wrong"));
      if (mode === "read") await assert.rejects(access(site, "a", id));
      const before = refresh;
      assert.deepEqual(
        await Promise.all([
          access(site, "a"),
          access(site, "a", mode === "write" ? id : undefined),
        ]),
        ["renewed-key", "renewed-key"],
      );
      assert.equal(refresh, before + 1);
      await call(site, "DELETE");
      await assert.rejects(access(site, "a"));
    }
  }
});
