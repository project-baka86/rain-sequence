import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";
import { openArchive } from "../server/archive.ts";
import { songs } from "../server/charts.ts";

test("别名按歌曲去重，三票采纳、撤票失效，屏蔽、权限与注销级联", async (t) => {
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
  async function req(
    cookie = "",
    body?: object,
    status = 200,
    path = "aliases",
  ) {
    const res = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, status, path + " " + data.error);
    return path === "account/register"
      ? res.headers.get("set-cookie")?.split(";")[0]
      : data;
  }
  const password = "test-alias-password";
  const register = (name: string) =>
    req("", { name, password }, 200, "account/register");
  const owner = await register("owner"),
    alice = await register("Alice"),
    bob = await register("Bob");
  process.env.ADMIN_ACCOUNT_ID = (await req(owner, undefined, 200, "me")).id;
  const bobId = (await req(bob, undefined, 200, "me")).id;
  const songId = songs[0].id;
  const proposal = { action: "propose", songId, alias: "试用 ABC" };
  assert.deepEqual(await req(), { logged: false, rows: [] });
  await req("", proposal, 401);
  await req(alice, { ...proposal, songId: -1 }, 404);
  await req(alice, { ...proposal, alias: "  " }, 400);
  await req(alice, { ...proposal, alias: "字".repeat(33) }, 400);
  await req(alice, { ...proposal, alias: songs[0].title }, 409);
  await req(alice, proposal);
  await req(bob, { ...proposal, alias: "试 用ａｂｃ" }, 409);
  const item = (await req(alice)).rows[0];
  assert.deepEqual(item, {
    id: item.id,
    songId,
    alias: proposal.alias,
    votes: 1,
    voted: true,
    accepted: false,
    canDelete: true,
  });
  const vote = { action: "vote", id: item.id },
    drop = { action: "delete", id: item.id };
  await req(bob, drop, 403);
  await req(bob, vote);
  assert.equal((await req(owner)).rows[0].voted, false);
  await req(owner, vote);
  assert.equal((await req()).rows[0].accepted, true);
  await req(bob, vote);
  assert.equal((await req()).rows[0].accepted, false);
  await req(bob, vote);
  await req(bob, { ...proposal, songId: songs[1].id });
  const bobPost = (await req()).rows[0];
  assert.equal((await req()).rows.length, 2);
  await req(owner, { action: "block", id: bobId, block: true }, 200, "admin");
  const visible = (await req()).rows;
  assert.equal(visible.length, 1);
  assert.equal(visible[0].votes, 2);
  assert.equal(visible[0].accepted, false);
  await req(owner, { action: "vote", id: bobPost.id }, 404);
  await req(owner, { action: "block", id: bobId, block: false }, 200, "admin");
  await req(owner, { action: "delete", id: bobPost.id });
  await req(alice, { password, confirm: "Alice" }, 200, "security/delete");
  assert.deepEqual((await req()).rows, []);
  await req(owner, vote, 404);
  await req(owner, proposal);
  const fresh = (await req()).rows[0];
  assert.equal(fresh.votes, 1);
  await req(owner, { action: "delete", id: fresh.id });
  assert.deepEqual((await req()).rows, []);
});
