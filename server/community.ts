import { upstream } from "./services.ts";
import express from "express";
import type { Express, Request, RequestHandler } from "express";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { InputError } from "./charts.ts";
import type { openArchive } from "./archive.ts";
import { scoreKey } from "../shared/model.ts";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const rand = () => randomBytes(24).toString("hex");
const env = process.env;
const admin = (id: string) => !!id && id === env.ADMIN_ACCOUNT_ID;
export function community(
  app: Express,
  db: DatabaseSync,
  session: (req: Request) => string,
  limit: RequestHandler,
  derive: (s: string, salt: string) => Promise<Buffer>,
  store?: ReturnType<typeof openArchive>,
) {
  db.exec(`CREATE TABLE IF NOT EXISTS member(id TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,email TEXT UNIQUE,blocked INTEGER DEFAULT 0,share INTEGER DEFAULT 0,bio TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS mailcodes(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,kind TEXT,email TEXT,expires INTEGER,code TEXT);
CREATE TABLE IF NOT EXISTS devices(key TEXT PRIMARY KEY REFERENCES sessions ON DELETE CASCADE,agent TEXT);
CREATE TABLE IF NOT EXISTS links(src TEXT REFERENCES accounts ON DELETE CASCADE,dst TEXT REFERENCES accounts ON DELETE CASCADE,PRIMARY KEY(src,dst));
CREATE TABLE IF NOT EXISTS site(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS apikeys(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,token TEXT UNIQUE);
INSERT OR IGNORE INTO member(id) SELECT id FROM accounts;`);
  const mail = !!(env.RESEND_API_KEY && env.MAIL_FROM);
  function actor(req: Request) {
    const u = db
      .prepare(
        "SELECT a.id,a.name,m.email,m.share,m.bio FROM accounts a JOIN member m ON m.id=a.id JOIN sessions s ON s.account=a.id WHERE s.key=? AND s.expires>? AND m.blocked=0",
      )
      .get(session(req), Date.now());
    if (!u) throw new InputError("请先登录。", 401);
    return { ...u, id: String(u.id), name: String(u.name) };
  }
  const setting = (k: string) =>
    String(db.prepare("SELECT v FROM site WHERE k=?").get(k)?.v ?? "");
  const publicInfo = () => ({
    notice: setting("notice"),
    closed: setting("closed") === "1",
    mail,
    captcha: env.TURNSTILE_SITE_KEY || "",
  });
  const json = express.json({ limit: "5kb" });
  app.get("/api/site", (_req, res) => res.json(publicInfo()));
  app.get("/api/me", (req, res) => {
    const user = actor(req);
    const devices = db
      .prepare(
        "SELECT s.rowid AS id,s.expires,d.agent,s.key=? AS current FROM sessions s LEFT JOIN devices d ON s.key=d.key WHERE account=? AND expires>? ORDER BY expires DESC",
      )
      .all(session(req), user.id, Date.now());
    const friends = db
      .prepare(
        `SELECT a.name,CASE WHEN EXISTS(SELECT 1 FROM links WHERE src=? AND dst=a.id) AND EXISTS(SELECT 1 FROM links WHERE dst=? AND src=a.id) THEN m.bio ELSE '' END AS bio,EXISTS(SELECT 1 FROM links WHERE src=? AND dst=a.id) AS sent,EXISTS(SELECT 1 FROM links WHERE dst=? AND src=a.id) AS received FROM accounts a JOIN member m ON a.id=m.id WHERE m.blocked=0 AND (sent OR received)`,
      )
      .all(user.id, user.id, user.id, user.id);
    res.json({
      ...user,
      admin: admin(user.id),
      devices,
      friends,
      mail,
      api: !!db.prepare("SELECT 1 FROM apikeys WHERE account=?").get(user.id),
    });
  });
  const valid = (p: unknown): p is string =>
    typeof p === "string" && p.length >= 10 && p.length <= 128 && !!p.trim();
  async function verify(req: Request, id: string) {
    const row = db.prepare("SELECT salt,hash FROM accounts WHERE id=?").get(id);
    const p = req.body?.password;
    if (
      !row ||
      !valid(p) ||
      !timingSafeEqual(
        await derive(p, String(row.salt)),
        row.hash as Uint8Array,
      ) ||
      actor(req).id !== id
    )
      throw new InputError("当前密码不正确。", 403);
  }
  function password(id: string, salt: string, key: Buffer) {
    db.prepare("UPDATE accounts SET salt=?,hash=? WHERE id=?").run(
      salt,
      key,
      id,
    );
    for (const table of ["sessions", "apikeys", "mailcodes"])
      db.prepare("DELETE FROM " + table + " WHERE account=?").run(id);
  }
  app.post("/api/security/:action", limit, json, async (req, res) => {
    const a = req.params.action,
      b = req.body || {};
    const recovery = a === "recover" || a === "reset";
    const u = recovery ? undefined : actor(req);
    const id =
      u?.id ||
      String(
        db
          .prepare("SELECT id FROM member WHERE email=? AND blocked=0")
          .get(String(b.email).trim().toLowerCase())?.id ?? "",
      );
    if (a === "recover" || a === "bind") {
      if (!mail) throw new InputError("邮件服务未配置。", 503);
      if (u) await verify(req, id);
      const email = String(b.email).trim().toLowerCase();
      if (
        !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email) ||
        email.length > 254
      )
        throw new InputError("邮箱格式错误");
      if (id) {
        const code = randomBytes(6).toString("hex");
        db.prepare("INSERT OR REPLACE INTO mailcodes VALUES(?,?,?,?,?)").run(
          id,
          a,
          email,
          Date.now() + 600000,
          hash(code),
        );
        const send = fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + env.RESEND_API_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: env.MAIL_FROM,
            to: [email],
            subject: "maiPulse " + (u ? "邮箱验证" : "找回密码"),
            text: "验证码 " + code + " ，10 分钟内有效。请勿分享。",
          }),
          signal: AbortSignal.timeout(10000),
        })
          .then((r) => r.ok)
          .catch(() => false);
        if (u && !(await send))
          throw new InputError("邮件发送失败，请检查服务配置。", 502);
      }
    } else if (a === "reset" || a === "verify") {
      const salt = rand();
      const key =
        a === "reset" && valid(b.next) ? await derive(b.next, salt) : null;
      if (a === "reset" && !key)
        throw new InputError("新密码需要 10–128 个字符");
      const info = db
        .prepare(
          "DELETE FROM mailcodes WHERE account=? AND kind=? AND expires>? AND code=? RETURNING email",
        )
        .get(
          id,
          key ? "recover" : "bind",
          Date.now(),
          hash(String(b.code).trim()),
        );
      if (!info) throw new InputError("验证码错误或过期");
      if (key) password(id, salt, key);
      else if (
        !db
          .prepare("UPDATE OR IGNORE member SET email=? WHERE id=?")
          .run(info.email, id).changes
      )
        throw new InputError("无法绑定此邮箱");
    } else if (a === "revoke") {
      db.prepare(
        "DELETE FROM sessions WHERE rowid=? AND account=? AND key<>?",
      ).run(Number(b.device), id, session(req));
    } else if (a === "profile") {
      db.prepare("UPDATE member SET bio=?,share=? WHERE id=?").run(
        String(b.bio || "").slice(0, 80),
        b.share === true ? 1 : 0,
        id,
      );
    } else if (a === "friend" || a === "remove") {
      const target = db
        .prepare(
          "SELECT a.id FROM accounts a JOIN member m ON m.id=a.id WHERE name=? AND blocked=0",
        )
        .get(String(b.name).trim())?.id;
      if (!target || target === id) throw new InputError("找不到该用户");
      if (a === "friend")
        db.prepare("INSERT OR IGNORE INTO links VALUES(?,?)").run(id, target);
      else
        db.prepare(
          "DELETE FROM links WHERE (src=? AND dst=?) OR (src=? AND dst=?)",
        ).run(id, target, target, id);
    } else if (a === "unkey") {
      db.prepare("DELETE FROM apikeys WHERE account=?").run(id);
    } else if (["delete", "password", "key"].includes(String(a))) {
      await verify(req, id);
      if (a === "password") {
        if (!valid(b.next)) throw new InputError("新密码需要 10–128 个字符");
        const salt = rand(),
          key = await derive(b.next, salt);
        actor(req);
        password(id, salt, key);
      } else if (a === "delete") {
        if (!store || b.confirm !== u?.name || admin(id))
          throw new InputError("请输入正确用户名，管理员需先移交权限");
        store.purge("account:" + id);
        db.prepare("DELETE FROM sessions WHERE account=?").run(id);
        db.prepare("DELETE FROM accounts WHERE id=?").run(id);
      } else {
        const token = "mai_" + rand();
        db.prepare("INSERT OR REPLACE INTO apikeys VALUES(?,?)").run(
          id,
          hash(token),
        );
        return res.json({ token });
      }
    } else throw new InputError("未知操作");
    res.json({ ok: true });
  });
  app.get("/api/v1/scores/:source", limit, (req, res) => {
    const source = req.params.source;
    const u = db
      .prepare(
        "SELECT account FROM apikeys JOIN member ON account=id WHERE token=? AND blocked=0",
      )
      .get(hash((req.get("authorization") || "").replace(/^Bearer /, "")));
    if (!u) throw new InputError("凭据无效", 401);
    if (source !== "adx" && source !== "local")
      throw new InputError("来源无效");
    res.json({
      scores: store?.read("account:" + u.account, source)?.scores || [],
    });
  });
  app.get("/api/board", limit, (req, res) => {
    const u = actor(req);
    const peers = db
      .prepare(
        "SELECT a.id,a.name,m.bio FROM member m JOIN accounts a ON m.id=a.id WHERE share=1 AND blocked=0",
      )
      .all();
    res.json(
      peers
        .map((x) => ({
          name: x.name,
          bio: x.bio,
          rating: store?.read("account:" + x.id, "local")?.rating ?? 0,
          me: x.id === u.id,
        }))
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 100),
    );
  });
  app.post("/api/battle", limit, json, (req, res) => {
    const u = actor(req);
    const target = db
      .prepare(
        "SELECT a.id FROM accounts a JOIN member m ON m.id=a.id JOIN links l ON l.dst=a.id JOIN links r ON r.src=a.id WHERE a.name=? AND l.src=? AND r.dst=? AND blocked=0",
      )
      .get(String(req.body?.name), u.id, u.id);
    if (!target) throw new InputError("请先互加好友", 403);
    const read = (id: string) =>
      store?.read("account:" + id, "local")?.scores || [];
    const rivals = new Map(
      read(String(target.id)).map((s) => [scoreKey(s), s.achievement]),
    );
    res.json(
      read(u.id)
        .filter((s) => rivals.has(scoreKey(s)))
        .map((s) => ({
          title: s.title,
          type: s.type,
          index: s.index,
          you: s.achievement,
          other: rivals.get(scoreKey(s)),
        })),
    );
  });
  let errors = 0;
  const recent: { name: string; at: string }[] = [];
  app.locals.recordFailure = (name: string) => {
    errors++;
    recent.unshift({
      name: /^[a-zA-Z]{1,40}$/.test(name) ? name : "Error",
      at: new Date().toISOString(),
    });
    recent.splice(20);
  };
  app.post("/api/admin", limit, json, (req, res) => {
    if (!admin(actor(req).id)) throw new InputError("无管理员权限", 403);
    const b = req.body || {};
    if (b.action === "block" && b.id !== env.ADMIN_ACCOUNT_ID) {
      db.prepare("UPDATE member SET blocked=? WHERE id=?").run(
        b.block ? 1 : 0,
        String(b.id),
      );
      db.prepare("DELETE FROM sessions WHERE account=?").run(String(b.id));
    }
    if (b.action === "site") {
      for (const [k, v] of Object.entries({
        notice: String(b.notice || "").slice(0, 300),
        closed: b.closed ? "1" : "0",
      }))
        db.prepare("INSERT OR REPLACE INTO site VALUES(?,?)").run(k, v);
    }
    const users = db
      .prepare(
        "SELECT a.id,name,blocked FROM accounts a JOIN member m ON a.id=m.id WHERE instr(lower(name),lower(?)) ORDER BY a.rowid DESC LIMIT 100",
      )
      .all(String(b.query || ""));
    res.json({
      ...publicInfo(),
      users,
      errors,
      recent,
      upstream,
      uptime: Math.round(process.uptime()),
      rss: Math.round(process.memoryUsage().rss / 1048576),
      count: db.prepare("SELECT COUNT(*) AS n FROM accounts").get()?.n,
    });
  });
  return {
    async gate(value: unknown) {
      if (publicInfo().closed) throw new InputError("暂时关闭注册", 403);
      if (env.TURNSTILE_SECRET || env.TURNSTILE_SITE_KEY) {
        if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY)
          throw new InputError("人机验证配置不完整", 503);
        const response = await fetch(
          "https://challenges.cloudflare.com/turnstile/v0/siteverify",
          {
            method: "POST",
            body: new URLSearchParams({
              secret: env.TURNSTILE_SECRET,
              response: String(value || ""),
            }),
            signal: AbortSignal.timeout(10000),
          },
        );
        if (!(await response.json()).success)
          throw new InputError("人机验证失败，请重试", 403);
      }
    },
  };
}
