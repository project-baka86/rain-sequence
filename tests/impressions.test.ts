import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import express, { type ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";
import { openArchive } from "../server/archive.ts";
import { scoreKey } from "../shared/model.ts";
import { sample } from "../server/demo.ts";

test("谱面印象按谱面隔离，登录互动、管理权限、封禁、级联及分页", async (t) => {
  for (const key of [
    "ADMIN_ACCOUNT_ID",
    "TURNSTILE_SECRET",
    "TURNSTILE_SITE_KEY",
  ])
    delete process.env[key];
  const dir = mkdtempSync(join(tmpdir(), "impressions-"));
  const path = join(dir, "accounts.sqlite");
  const app = express(),
    store = openArchive(":memory:"),
    accounts = registerAccounts(app, path, store);
  const errors: ErrorRequestHandler = (e, _req, res, _next) =>
    res.status(e.status || 500).json({ error: e.message });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const fixture = new DatabaseSync(path);
  t.after(() => {
    server.close();
    fixture.close();
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const base =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port +
    "/api/";
  async function call(route: string, cookie = "", body?: object, status = 200) {
    const res = await fetch(base + route, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, status, route + " " + data.error);
    if (route.startsWith("account/"))
      return res.headers.get("set-cookie")?.split(";")[0];
    return data;
  }
  const [s1, s2] = sample().scores;
  const path1 = "impressions/" + scoreKey(s1),
    path2 = "impressions/" + scoreKey(s2);
  const password = "test-impression-password";
  const create = (name: string) =>
    call("account/register", "", { name, password });
  const admin = await create("staff"),
    alice = await create("Alice"),
    bob = await create("Bob");
  const staffId = (await call("me", admin)).id;
  process.env.ADMIN_ACCOUNT_ID = staffId;
  const bobId = (await call("me", bob)).id;
  const write = (text: string, parent?: number) => ({
    action: "write",
    text,
    parent,
  });
  assert.deepEqual(await call(path1), { logged: false, rows: [] });
  await call("impressions/1/purple/999", "", undefined, 404);
  await call(path1, "", write("访客"), 401);
  await call(path1, alice, write("   "), 400);
  await call(path1, alice, write("练".repeat(201)), 400);
  assert.deepEqual(await call(path1, alice, write("  主贴  ")), { ok: true });
  const root = (await call(path1)).rows[0];
  const id = root.id;
  assert.equal(root.text, "主贴");
  assert.equal(root.canDelete, false);
  assert.ok(Number.isFinite(Date.parse(root.at)));
  assert.equal((await call(path1, alice)).rows[0].canDelete, true);
  assert.equal((await call(path1, admin)).rows[0].canDelete, true);
  const like = { action: "like", id };
  await call(path2, bob, like, 404);
  await call(path2, bob, write("跨谱回复", id), 404);
  await call(path1, bob, { action: "delete", id }, 403);
  await call(path1, bob, write("回复", id));
  const reply = (await call(path1, alice)).rows[1];
  assert.equal(reply.parent, id);
  await call(path1, alice, write("二级回复", reply.id), 400);
  await call(path1, bob, like);
  const liked = await call(path1, bob);
  assert.equal(liked.logged, true);
  assert.equal(liked.rows[0].liked, true);
  assert.equal((await call(path1)).rows[0].likes, 1);
  await call(path1, bob, like);
  assert.equal((await call(path1)).rows[0].likes, 0);
  await call(path1, bob, like);
  await call("admin", admin, { action: "block", id: bobId, block: true });
  const hidden = await call(path1);
  assert.equal(hidden.rows.length, 1);
  assert.equal(hidden.rows[0].likes, 0);
  await call("admin", admin, { action: "block", id: bobId, block: false });
  const fresh = await call("account/login", "", { name: "Bob", password });
  await call("security/delete", fresh, { confirm: "Bob", password });
  const cleaned = await call(path1);
  assert.equal(cleaned.rows.length, 1);
  assert.equal(cleaned.rows[0].likes, 0);
  await call(path1, admin, write("回帖", id));
  await call(path1, alice, { action: "delete", id });
  assert.equal((await call(path1)).rows.length, 0);
  await call(path1, alice, write("可移除"));
  await call(path1, admin, {
    action: "delete",
    id: (await call(path1)).rows[0].id,
  });
  assert.equal((await call(path1)).rows.length, 0);

  const add = fixture.prepare(
    "INSERT INTO impressions(chart,author,parent,text,at) VALUES(?,?,?,?,?)",
  );
  for (let i = 0; i < 31; i++) {
    const root = add.run(
      scoreKey(s1),
      staffId,
      null,
      "帖" + i,
      new Date().toISOString(),
    );
    for (let j = 0; j < 6; j++)
      add.run(
        scoreKey(s1),
        staffId,
        root.lastInsertRowid,
        "回复" + j,
        new Date().toISOString(),
      );
  }
  const page = (await call(path1)).rows;
  assert.equal(page.length, 180);
  assert.equal(page[0].text, "帖30");
  assert.equal(page[1].text, "回复1");
  assert.equal(page[179].text, "回复5");
  assert.equal((await call(path2)).rows.length, 0);
});
