import { githubLogin } from "./github.ts";
import { community, sessionLifetime as lifetime } from "./community.ts";
import type { openArchive } from "./archive.ts";
import { randomBytes, createHash, timingSafeEqual, scrypt } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import type { Express, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { InputError } from "./charts.ts";

const token = () => randomBytes(32).toString("hex");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
function sessionKey(req: Request) {
  const cookie = req.headers.cookie?.match(
    /(?:^|;\s*)mai_session=([a-f0-9]{64})(?=;|$)/,
  )?.[1];
  return cookie ? digest(cookie) : "";
}
function cookieSettings(req: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: req.secure || req.get("x-forwarded-proto") === "https",
  };
}
export function registerAccounts(
  app: Express,
  path: string,
  store?: ReturnType<typeof openArchive>,
) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE UNIQUE,salt TEXT NOT NULL,hash BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS github_identity(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,github INTEGER UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS expires_at ON sessions(expires);
 CREATE INDEX IF NOT EXISTS sessions_by_account ON sessions(account);`);

  const remove = db.prepare("DELETE FROM sessions WHERE key=? OR expires<=?");
  function current(req: Request) {
    const key = sessionKey(req);
    if (key) return active.get(key, Date.now());
  }
  function login(
    req: Request,
    res: Response,
    id: string,
    name: string,
    create?: () => void,
    redirect = false,
  ) {
    const secret = token();
    db.exec("BEGIN IMMEDIATE");
    try {
      create?.();
      if (
        db.prepare("SELECT blocked FROM member WHERE id=?").get(id)?.blocked !==
        0
      )
        throw new InputError("账号不可用", 403);
      remove.run(sessionKey(req), Date.now());
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(secret),
        id,
        Date.now() + lifetime,
      );
      db.prepare("INSERT INTO devices VALUES(?,?)").run(
        digest(secret),
        (req.get("user-agent") || "").slice(0, 140),
      );
      db.exec("COMMIT");
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
    res.cookie("mai_session", secret, {
      ...cookieSettings(req),
      maxAge: lifetime,
    });
    if (redirect) return res.redirect("/#login?github=success");
    res.json({ name });
  }
  // Each call allocates a separate IP counter. Normal usage must not consume login attempts.
  const throttle = (limit = 20, windowMs = 15 * 60 * 1000) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "尝试次数过多，请稍后再试。" },
    });
  const hub = community(app, db, sessionKey, throttle, derive, store);
  githubLogin(app, db, throttle(), hub.captcha, hub.closed, login);
  const active = db.prepare(
    "SELECT a.id,a.name FROM accounts a JOIN sessions s ON a.id=s.account JOIN member m ON m.id=a.id WHERE s.key=? AND s.expires>? AND m.blocked=0",
  );
  app.get("/api/account", (req, res) => {
    const user = current(req);
    if (!user && sessionKey(req))
      res.clearCookie("mai_session", cookieSettings(req));
    res.json({ name: user?.name ?? null });
  });
  app.post("/api/account/logout", (req, res) => {
    remove.run(sessionKey(req), Date.now());
    res.clearCookie("mai_session", cookieSettings(req));
    res.json({ ok: true });
  });
  for (const action of ["login", "register"]) {
    app.post(
      "/api/account/" + action,
      throttle(),
      express.json({ limit: "4kb" }),
      async (req, res) => {
        const name =
          typeof req.body?.name === "string" ? req.body.name.trim() : "";
        const password = req.body?.password;
        if (
          !(action === "login" && name.includes("@") && name.length <= 254) &&
          !/^[\p{L}\p{N}_-]{3,24}$/u.test(name)
        )
          throw new InputError(
            "用户名需为 3–24 个字母、汉字、数字、下划线或短横线。",
          );
        if (
          typeof password !== "string" ||
          password.length < 10 ||
          password.length > 128 ||
          !password.trim()
        )
          throw new InputError("密码需为 10–128 个字符。");
        if (action === "register") {
          const email =
            req.body.email === undefined ? null : hub.normalize(req.body.email);
          if (email === null) await hub.captcha(req.body.captcha);
          if (hub.closed()) throw new InputError("暂时关闭注册", 403);
          const id = token(),
            salt = token(),
            hash = await derive(password, salt);
          login(req, res, id, name, () => {
            const added = db
              .prepare(
                "INSERT INTO accounts VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING",
              )
              .run(id, name, salt, hash);
            if (!added.changes) throw new InputError("该用户名已被使用。", 409);
            if (email) hub.consume(email, req.body.code);
            db.prepare("INSERT INTO member(id,email) VALUES(?,?)").run(
              id,
              email,
            );
          });
        } else {
          const row = db
            .prepare(
              name.includes("@")
                ? "SELECT a.* FROM accounts a JOIN member m ON m.id=a.id WHERE m.email=?"
                : "SELECT * FROM accounts WHERE name=?",
            )
            .get(name.includes("@") ? name.toLowerCase() : name);
          const hash = await derive(password, row ? String(row.salt) : token());
          if (
            !row ||
            (row.hash as Uint8Array).length !== hash.length ||
            !timingSafeEqual(hash, row.hash as Uint8Array)
          )
            throw new InputError("邮箱、用户名或密码错误。", 401);
          if (
            !db
              .prepare(
                "SELECT 1 FROM accounts a JOIN member m ON a.id=m.id WHERE a.id=? AND a.salt=? AND (? IS NULL OR m.email=?)",
              )
              .get(
                row.id,
                row.salt,
                name.includes("@") ? name : null,
                name.toLowerCase(),
              )
          )
            throw new InputError("请重新登录", 401);
          login(req, res, String(row.id), String(row.name));
        }
      },
    );
  }
  return {
    archiveOwner(req: Request, guest: () => string) {
      if (!sessionKey(req)) return guest();
      const user = current(req);
      if (!user)
        throw new InputError("登录状态已过期，请刷新并重新登录。", 401);
      return "account:" + user.id;
    },
    connectionOwner(req: Request, guest: () => string) {
      if (!sessionKey(req)) return guest();
      if (!current(req)) throw new InputError("请重新登录。", 401);
      return "session:" + sessionKey(req);
    },
    check: () => db.prepare("SELECT 1 FROM accounts LIMIT 1").get(),
    close: () => db.close(),
  };
}
