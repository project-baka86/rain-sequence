import test from "node:test";
import { once } from "node:events";
import assert from "node:assert/strict";
import express, { type ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";

test("常规社区、插件和后台访问不占用登录额度，解封不会恢复原有授权", async (t) => {
  for (const key of [
    "TURNSTILE_SECRET",
    "TURNSTILE_SITE_KEY",
    "ADMIN_ACCOUNT_ID",
  ])
    delete process.env[key];
  process.env.RESEND_API_KEY = "test-only";
  process.env.MAIL_FROM = "demo@example.invalid";
  const fetchLocal = globalThis.fetch;
  let pendingCode = "";
  t.mock.method(
    globalThis,
    "fetch",
    async (url: unknown, init: RequestInit) => {
      assert.equal(url, "https://api.resend.com/emails");
      pendingCode = JSON.parse(String(init.body)).text.split(" ")[1];
      return Response.json({ ok: true });
    },
  );
  const app = express(),
    accounts = registerAccounts(app, ":memory:");
  const errors: ErrorRequestHandler = (error, _req, res, _next) =>
    res.status(error.status || 500).json({ error: error.message });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    accounts.close();
  });
  const base =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port +
    "/api/";
  const request = async (
    path: string,
    cookie: string,
    body?: object,
    authorization = "",
    status = 200,
  ) => {
    const res = await fetchLocal(base + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, authorization, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, status, path + " " + (data.error || ""));
    return { ...data, cookie: res.headers.get("set-cookie")?.split(";")[0] };
  };
  const password = "test-passphrase",
    name = "sample";
  const admin = (
    await request("account/register", "", { name: "owner", password })
  ).cookie;
  process.env.ADMIN_ACCOUNT_ID = (await request("me", admin)).id;
  const user = (await request("account/register", "", { name, password }))
    .cookie;
  const id = (await request("me", user)).id;
  const key =
    "Bearer " + (await request("security/key", user, { password })).token;
  for (let i = 0; i < 8; i++) {
    await request("board", user);
    await request("v1/scores/local", "", undefined, key);
    await request("admin", admin, { action: "read" });
  }
  const otherDevice = (await request("account/login", "", { name, password }))
    .cookie;
  await request("security/bind", otherDevice, {
    password,
    email: "sample@example.invalid",
  });
  assert.ok(pendingCode);
  await request("admin", admin, { action: "block", id, block: true });
  await request("me", user, undefined, "", 401);
  await request("v1/scores/local", "", undefined, key, 401);
  await request("admin", admin, { action: "block", id, block: false });
  await request("me", otherDevice, undefined, "", 401);
  await request("v1/scores/local", "", undefined, key, 401);
  const fresh = (await request("account/login", "", { name, password })).cookie;
  assert.equal((await request("me", fresh)).api, false);
  await request("security/verify", fresh, { code: pendingCode }, "", 400);
  const current =
    "Bearer " + (await request("security/key", fresh, { password })).token;
  await request("v1/scores/local", "", undefined, current);
  await request("security/password", fresh, {
    password,
    next: "replacement-passphrase",
  });
  await request("me", fresh, undefined, "", 401);
  await request("v1/scores/local", "", undefined, current, 401);
});
