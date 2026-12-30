import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import express, { type ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";

test("邮箱验证、重置和 GitHub 登录隔离及一次性回调", async (t) => {
  Object.assign(process.env, {
    RESEND_API_KEY: "fake",
    MAIL_FROM: "auth@example.invalid",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    OAUTH_ORIGIN: "https://example.invalid",
    TURNSTILE_SECRET: "",
    TURNSTILE_SITE_KEY: "",
  });
  const local = fetch;
  let code = "",
    challenge = "",
    login = "alice";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === "https://api.resend.com/emails") {
      code = JSON.parse(String(init.body)).text.split(" ")[1];
      return Response.json({});
    }
    if (url === "https://github.com/login/oauth/access_token") {
      const params = new URLSearchParams(String(init.body));
      assert.equal(
        params.get("redirect_uri"),
        "https://example.invalid/api/account/github/callback",
      );
      assert.equal(
        createHash("sha256")
          .update(params.get("code_verifier")!)
          .digest("base64url"),
        challenge,
      );
      return Response.json({ access_token: "provider-token" });
    }
    assert.equal(url, "https://api.github.com/user");
    assert.equal(
      new Headers(init.headers).get("authorization"),
      "Bearer provider-token",
    );
    return Response.json({ id: 12345, login });
  });
  const app = express(),
    db = registerAccounts(app, ":memory:");
  const errors: ErrorRequestHandler = (e, _req, res, _next) =>
    res.status(e.status || 500).json({ error: e.message });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    db.close();
  });
  const base =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port +
    "/api/";
  async function call(path: string, body?: object, cookie = "", status = 200) {
    const res = await local(base + path, {
      method: body ? "POST" : "GET",
      redirect: "manual",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(body),
    });
    const data = status === 302 ? {} : await res.json();
    assert.equal(res.status, status, path + " " + JSON.stringify(data));
    return {
      ...data,
      location: res.headers.get("location"),
      cookie: res.headers.getSetCookie().at(-1)?.split(";")[0],
    };
  }
  const email = "Alice@example.invalid",
    name = "gh_alice",
    password = "test-password",
    next = "new-password";
  await call("account/code", { email });
  await call("account/code", { email }, "", 429);
  await call(
    "account/register",
    { name, password, email, code: "wrong" },
    "",
    400,
  );
  const user = await call("account/register", { name, password, email, code });
  await call(
    "account/register",
    { name: "another", password, email, code },
    "",
    400,
  );
  const other = await call("account/login", {
    name: email.toUpperCase(),
    password,
  });
  assert.equal(other.name, name);
  await call("security/recover", { email });
  await call("security/reset", { email, code, next });
  await call("security/reset", { email, code, next }, "", 400);
  for (const c of [user.cookie, other.cookie])
    assert.equal((await call("account", undefined, c)).name, null);
  await call("account/login", { name: email, password }, "", 401);
  assert.equal(
    (await call("account/login", { name: email, password: next })).name,
    name,
  );
  async function github() {
    const start = await call("account/github/start", {});
    const params = new URL(start.url).searchParams;
    challenge = params.get("code_challenge")!;
    const path = "account/github/callback?code=ok&state=" + params.get("state");
    assert.match((await call(path, undefined, "", 302)).location, /expired/);
    const result = await call(path, undefined, start.cookie, 302);
    assert.match(result.location, /success/);
    assert.match(
      (await call(path, undefined, start.cookie, 302)).location,
      /expired/,
    );
    return result.cookie;
  }
  const first = await github(),
    profile = await call("me", undefined, first);
  assert.notEqual(profile.name, name);
  assert.equal(profile.needsPassword, true);
  await call("account/login", { name: profile.name, password }, "", 401);
  await call("security/password", { next }, first);
  await call("me", undefined, first, 401);
  assert.equal(
    (await call("account/login", { name: profile.name, password: next })).name,
    profile.name,
  );
  login = "renamed";
  const second = await github();
  assert.equal((await call("me", undefined, second)).id, profile.id);
  await call("security/password", { next }, second, 403);
  await call("account/logout", {}, second);
  await call("me", undefined, second, 401);
});
