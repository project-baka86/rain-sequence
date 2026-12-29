import { DatabaseSync } from "node:sqlite";
import { snapshotIfDue } from "../server/snapshots.ts";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  renameSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

const dir = mkdtempSync(join(tmpdir(), "quartz-"));
const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const port = String(socket.address().port);
await new Promise((resolve) => socket.close(resolve));
const root = "http://127.0.0.1:" + port;
const env = {
  PORT: port,
  NODE_ENV: "production",
  MAI_DATA_DIR: join(dir, "data"),
  BACKUP_DIR: join(dir, "backups"),
};
const version = JSON.parse(readFileSync("package.json")).version;
let app;
async function start() {
  app = spawn(process.execPath, ["server/index.ts", "--production"], {
    env,
    stdio: "inherit",
  });
  for (let n = 0; n < 150 && app.exitCode === null; n++) {
    const r = await fetch(root + "/healthz").catch(() => null);
    if (r?.ok) {
      assert.deepEqual(await r.json(), { ok: true, version });
      return;
    }
    await sleep(100);
  }
  throw Error("Startup failed");
}
async function stop() {
  if (app && app.exitCode === null) {
    const done = once(app, "exit");
    app.kill("SIGTERM");
    assert.equal((await done)[0], 0);
  }
}
const credentials = JSON.stringify({
  name: "quartz_test",
  password: randomUUID(),
});
const send = (path, body, cookie = "", type = "application/json") =>
  fetch(root + "/api/" + path, {
    method: "POST",
    headers: { "x-mai-client": "web", "content-type": type, cookie },
    body,
  });
async function sign(action) {
  const res = await send("account/" + action, credentials);
  assert.equal(res.status, 200);
  return res.headers.get("set-cookie").split(";")[0];
}
const query = (cookie) =>
  send("query", JSON.stringify({ source: "local" }), cookie);
try {
  await start();
  for (const path of [
    "/api/demo",
    "/example.json",
    "/adx-example.json",
    "/api/demo.json",
  ])
    assert.equal((await fetch(root + path)).status, 404);
  assert.doesNotMatch(await (await fetch(root + "/sw.js")).text(), /api\/demo/);
  assert.equal((await send("query", "{")).status, 400);
  assert.equal(
    (await send("query", JSON.stringify({ id: "x".repeat(5000) }))).status,
    413,
  );
  assert.equal((await query("")).status, 404);
  const cookie = await sign("register");
  const upload = await send(
    "import/local?confirm=1",
    readFileSync("tests/fixtures/example.json"),
    cookie,
    "application/octet-stream",
  );
  assert.equal(upload.status, 200);
  const scores = (await upload.json()).profile.scores;
  assert.equal(scores.length, 2);
  assert.equal((await query("")).status, 404);
  // Hold a separate writer lock only in the isolated test directory.
  const writer = new DatabaseSync(join(env.MAI_DATA_DIR, "profiles.sqlite"));
  try {
    writer.exec("BEGIN IMMEDIATE");
    const locked = await send(
      "import/local?confirm=1&name=private-test-marker",
      readFileSync("tests/fixtures/example.json"),
      cookie,
      "application/octet-stream",
    );
    assert.equal(locked.status, 503);
    assert.equal(locked.headers.get("retry-after"), "10");
    const details = await locked.json();
    assert.match(details.requestId, /^[a-f0-9]{16}$/);
    assert.equal(details.requestId, locked.headers.get("x-request-id"));
    assert.doesNotMatch(
      JSON.stringify(details),
      /SQLITE|private-test-marker|sqlite|stack/i,
    );
  } finally {
    writer.close();
  }
  await stop();
  await start();
  assert.deepEqual((await (await query(cookie)).json()).scores, scores);
  mkdirSync(env.BACKUP_DIR);
  const snap = await snapshotIfDue(env.MAI_DATA_DIR, env.BACKUP_DIR);
  assert.ok(snap);
  assert.equal(
    await snapshotIfDue(env.MAI_DATA_DIR, env.BACKUP_DIR),
    undefined,
  );
  await stop();
  env.MAI_DATA_DIR = join(dir, "restored");
  mkdirSync(env.MAI_DATA_DIR);
  execFileSync(process.execPath, ["server/backup.mjs", "restore", snap], {
    env,
  });
  await start();
  assert.equal((await query(cookie)).status, 401);
  const fresh = await sign("login");
  assert.deepEqual((await (await query(fresh)).json()).scores, scores);
  const history = await fetch(root + "/api/uploads", {
    headers: { cookie: fresh },
  });
  assert.equal((await history.json()).length, 1);
  await stop();
  renameSync(
    join(env.MAI_DATA_DIR, "accounts.sqlite"),
    join(dir, "hold.sqlite"),
  );
  assert.throws(
    () =>
      execFileSync(process.execPath, ["server/index.ts"], {
        env,
        stdio: "pipe",
        timeout: 10000,
      }),
    /Incomplete SQLite/,
  );
  console.log(
    "Production: clean start, errors, isolated accounts, restart, backup, restore, session revocation and partial volume guard passed",
  );
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
