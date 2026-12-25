import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";
import { openArchive } from "../server/archive.ts";
import { sample } from "../server/demo.ts";
import { songs } from "../server/charts.ts";
import { simulate, tendency } from "../shared/planner.ts";
import { suggestions } from "../shared/insights.ts";
test("模拟收益不重复，单谱历史和删除按档案隔离", () => {
  const p = sample(),
    s = p.scores[0],
    x = suggestions(p, songs)[0];
  assert.equal(simulate(p, [x, x]), simulate(p, []) + x.gain);
  assert.equal(tendency(p, {}).n, 0);
  const store = openArchive(":memory:");
  try {
    const profile = store.merge("a", "local", [s], "Alice");
    const b = store.history("a", 100)[0];
    assert.equal(b.delta, profile.rating);
    assert.equal(
      store.track("a", s.id, s.type, s.index)[0].achievement,
      s.achievement,
    );
    assert.equal(store.track("b", s.id, s.type, s.index).length, 0);
    store.dropBatch("b", Number(b.id));
    assert.equal(store.history("a", 100).length, 1);
    store.dropBatch("a", Number(b.id));
    assert.equal(store.history("a", 100).length, 0);
    assert.equal(store.read("a", "local")?.rating, profile.rating);
  } finally {
    store.close();
  }
});
test("好友互认、隐私、密钥撤销、封禁、账号注销", async (t) => {
  for (const k of [
    "TURNSTILE_SITE_KEY",
    "TURNSTILE_SECRET",
    "ADMIN_ACCOUNT_ID",
  ])
    delete process.env[k];
  const app = express(),
    store = openArchive(":memory:"),
    accounts = registerAccounts(app, ":memory:", store);
  const errors: ErrorRequestHandler = (err, _req, res, _next) =>
    res.status(err.status || 500).json({ error: err.message });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    accounts.close();
    store.close();
  });
  const root =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port +
    "/api/";
  const call = async (
    path: string,
    cookie = "",
    body?: object,
    status = 200,
    authorization = "",
  ) => {
    const r = await fetch(root + path, {
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", cookie, authorization },
    });
    const data = await r.json();
    assert.equal(r.status, status, path + ":" + data.error);
    return { ...data, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  };
  const password = "a-long-password1";
  const alice = (
    await call("account/register", "", { name: "alice", password })
  ).cookie;
  const bob = (await call("account/register", "", { name: "bob", password }))
    .cookie;
  const me = await call("me", alice),
    b = await call("me", bob);
  await call("admin", alice, {}, 403);
  process.env.ADMIN_ACCOUNT_ID = me.id;
  for (const id of [me.id, b.id])
    store.merge("account:" + id, "local", [sample().scores[0]], "demo");
  await call("security/friend", alice, { name: "bob" });
  await call("battle", alice, { name: "bob" }, 403);
  await call("security/friend", bob, { name: "alice" });
  assert.equal((await call("me", alice)).friends[0].received, 1);
  assert.ok((await call("battle", alice, { name: "bob" }))[0]);
  assert.equal((await call("board", bob))[0], undefined);
  await call("security/profile", alice, { share: true });
  assert.equal((await call("board", bob))[0].name, "alice");
  const key = "Bearer " + (await call("security/key", bob, { password })).token;
  assert.equal(
    (await call("v1/scores/local", "", undefined, 200, key)).scores.length,
    1,
  );
  await call("security/unkey", bob, {});
  await call("v1/scores/local", "", undefined, 401, key);
  await call("admin", alice, { action: "block", id: b.id, block: true });
  await call("me", bob, undefined, 401);
  await call("admin", alice, { action: "block", id: b.id, block: false });
  const login = await call("account/login", "", { name: "bob", password });
  await call("security/delete", login.cookie, { confirm: "bob", password });
  assert.equal(store.read("account:" + b.id, "local"), undefined);
  assert.equal((await call("me", alice)).friends.length, 0);
});
test("邮件绑定、找回密码、旧设备下线、Turnstile 注册校验（模拟上游）", async (t) => {
  const original = globalThis.fetch;
  let code = "";
  process.env.RESEND_API_KEY = "test-only";
  process.env.MAIL_FROM = "test@example.invalid";
  process.env.TURNSTILE_SITE_KEY = "test-only";
  process.env.TURNSTILE_SECRET = "test-only";
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://challenges.cloudflare.com/"))
      return Response.json({
        success:
          new URLSearchParams(String(init?.body)).get("response") === "pass",
      });
    if (String(input) === "https://api.resend.com/emails") {
      code = JSON.parse(String(init?.body)).text.split(" ")[1];
      return Response.json({ ok: true });
    }
    return original(input, init);
  };
  const app = express(),
    accounts = registerAccounts(app, ":memory:");
  const errors: ErrorRequestHandler = (err, _req, res, _next) =>
    res.status(err.status || 500).json({ error: err.message });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    globalThis.fetch = original;
    server.close();
    accounts.close();
    for (const k of [
      "RESEND_API_KEY",
      "MAIL_FROM",
      "TURNSTILE_SITE_KEY",
      "TURNSTILE_SECRET",
    ])
      delete process.env[k];
  });
  const root =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port +
    "/api/";
  const post = (p: string, body: object, cookie = "") =>
    fetch(root + p, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    });
  const name = "mailtest",
    password = "test-password-old",
    next = "test-password-new",
    email = "mail@example.invalid";
  assert.equal(
    (await post("account/register", { name, password })).status,
    403,
  );
  const r = await post("account/register", { name, password, captcha: "pass" });
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  assert.ok((await post("security/bind", { email, password }, cookie)).ok);
  assert.ok(code);
  assert.ok((await post("security/verify", { code }, cookie)).ok);
  assert.ok((await post("security/recover", { email })).ok);
  assert.ok((await post("security/reset", { email, code, next })).ok);
  assert.equal(
    (await post("security/reset", { email, code, next })).status,
    400,
  );
  assert.equal((await fetch(root + "me", { headers: { cookie } })).status, 401);
  assert.equal((await post("account/login", { name, password })).status, 401);
  assert.ok((await post("account/login", { name, password: next })).ok);
});
