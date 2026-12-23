import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { registerAccounts } from "../server/accounts.ts";
test("注册、登录、令牌失效、跨设备档案和用户隔离", async (t) => {
  const app = express();
  const accounts = registerAccounts(app, ":memory:");
  app.get("/owner", (req, res) =>
    res.json({
      key: accounts.archiveOwner(req, () => "guest"),
      connection: accounts.connectionOwner(req, () => "guest"),
    }),
  );
  const errors: ErrorRequestHandler = (err, _req, res, _next) =>
    res.status(err.status || 500).json({ error: err.message });
  app.use(errors);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    accounts.close();
  });
  const root =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port;
  const send = (
    action: string,
    name = "Mizuki",
    password = "test-long-password",
    cookie = "",
  ) =>
    fetch(root + "/api/account/" + action, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ name, password }),
    });
  const info = async (cookie: string) => {
    const res = await fetch(root + "/owner", { headers: { cookie } });
    assert.equal(res.status, 200);
    return res.json();
  };
  const extract = (r: Response) => r.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await send("register", "ab", "short")).status, 400);
  const result = await send("register");
  assert.equal(result.status, 200);
  assert.match(result.headers.get("set-cookie")!, /HttpOnly/);
  assert.deepEqual(await result.json(), { name: "Mizuki" });
  const a = extract(result);
  assert.equal((await send("register", "mizuki")).status, 409);
  assert.equal(
    (await send("login", "Mizuki", "different-password")).status,
    401,
  );
  const a2 = extract(await send("login"));
  const b = extract(await send("register", "another"));
  assert.notEqual(a, a2);
  const owner = await info(a);
  assert.notEqual(owner.key, "guest");
  assert.equal(owner.key, (await info(a2)).key);
  assert.notEqual(owner.connection, (await info(a2)).connection);
  assert.notEqual(owner.key, (await info(b)).key);
  await send("logout", "", "", a);
  assert.equal(
    (await fetch(root + "/owner", { headers: { cookie: a } })).status,
    401,
  );
  assert.equal((await info(a2)).key, owner.key);
});
