import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";
import { openArchive } from "../server/archive.ts";
import { sample } from "../server/demo.ts";
import { scoreKey } from "../shared/model.ts";

test("个人空间独立授权与撤销，好友动态自愿分享，挑战清单随关系解除清除", async (t) => {
  for (const k of [
    "TURNSTILE_SECRET",
    "TURNSTILE_SITE_KEY",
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
  const base =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port +
    "/api/";
  async function req(path: string, cookie = "", body?: object, status = 200) {
    const res = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, status, path + " " + data?.error);
    return path === "account/register"
      ? res.headers.get("set-cookie")?.split(";")[0]
      : data;
  }
  const password = "test-password-1234";
  const register = (name: string) =>
    req("account/register", "", { name, password });
  const alice = await register("Alice"),
    bob = await register("Bob"),
    other = await register("Other");
  const a = await req("me", alice),
    b = await req("me", bob);
  assert.equal(a.space, null);
  const config = {
    favorites: [42, 42],
    theme: "system",
    accent: "auto",
    dashboard: "11101",
  };
  await req("workspace", "", { action: "read" }, 401);
  await req("workspace", alice, {
    action: "save",
    data: { ...config, avatar: "secret" },
  });
  assert.deepEqual((await req("workspace", alice, { action: "read" })).data, {
    ...config,
    favorites: [42],
  });
  assert.equal(await req("workspace", bob, { action: "read" }), null);
  assert.equal(await req("workspace", alice, { action: "delete" }), null);
  assert.equal(a.activity, false);
  const [s, x] = sample().scores;
  const chart = scoreKey(s);
  store.merge(
    "account:" + a.id,
    "local",
    [{ ...s, achievement: 98.5 }],
    "Archive Name",
  );
  store.merge("account:" + a.id, "adx", [x], "ADX only");
  store.merge("account:" + b.id, "local", [s], "Bob");
  await req("social", "", { action: "publish" }, 401);
  await req("space", "", { token: "invalid" }, 404);
  const basic = await req("social", alice, { action: "publish" });
  assert.deepEqual(await req("space", "", basic), {
    name: "Alice",
    bio: "",
    shared: false,
  });
  const full = await req("social", alice, { action: "publish", scores: true });
  await req("space", "", basic, 404);
  const profile = await req("space", "", full);
  assert.equal(profile.scores.length, 1);
  assert.equal(profile.scores[0].id, s.id);
  assert.equal(profile.scores[0].time, undefined);
  assert.equal(profile.name, "Alice");
  assert.equal(profile.id, undefined);
  assert.equal(profile.code, undefined);
  await req("social", alice, { action: "revoke" });
  await req("space", "", full, 404);
  const action = (cookie: string, name: string) =>
    req("security/friend", cookie, { name });
  await action(alice, "Bob");
  const challenge = { action: "create", chart, goal: 100, name: "Bob" };
  await req("challenges", alice, challenge, 403);
  await action(bob, "Alice");
  assert.deepEqual(await req("social", bob, { action: "feed" }), []);
  await req("social", alice, { action: "activity", enabled: true });
  store.merge("account:" + a.id, "local", [x], "Archive Name");
  const events = await req("social", bob, { action: "feed" });
  assert.equal(events.length, 1);
  assert.equal(events[0].name, "Alice");
  assert.deepEqual(await req("social", other, { action: "feed" }), []);
  await req("social", alice, { action: "activity", enabled: false });
  assert.deepEqual(await req("social", bob, { action: "feed" }), []);
  await req("challenges", alice, { ...challenge, chart: scoreKey(x) }, 400);
  await req("challenges", alice, { ...challenge, goal: 102 }, 400);
  const [task] = await req("challenges", alice, challenge);
  assert.equal(task.you, 98.5);
  assert.equal(task.mine, true);
  await req("challenges", alice, challenge, 409);
  store.merge("account:" + a.id, "local", [s], "Archive Name");
  const [updated] = await req("challenges", bob, {
    action: "list",
    name: "Alice",
  });
  assert.equal(updated.other, s.achievement);
  assert.equal(updated.mine, false);
  await req(
    "challenges",
    other,
    { action: "remove", name: "Bob", id: task.id },
    403,
  );
  await req("security/remove", alice, { name: "Bob" });
  await req("challenges", alice, challenge, 403);
  await action(alice, "Bob");
  await action(bob, "Alice");
  assert.deepEqual(
    await req("challenges", alice, { action: "list", name: "Bob" }),
    [],
  );
  const link = await req("social", alice, { action: "publish" });
  await req("security/password", alice, {
    password,
    next: "changed-password-123",
  });
  await req("space", "", link, 404);
});
