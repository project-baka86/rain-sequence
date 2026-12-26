import { registerAliases } from "./aliases.ts";
import { upstream } from "./services.ts";
import express from "express";
import type { Express, Request, RequestHandler } from "express";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { InputError, byId } from "./charts.ts";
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
  throttle: (limit?: number, windowMs?: number) => RequestHandler,
  derive: (s: string, salt: string) => Promise<Buffer>,
  store?: ReturnType<typeof openArchive>,
) {
  db.exec(`CREATE TABLE IF NOT EXISTS member(id TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,email TEXT UNIQUE,blocked INTEGER DEFAULT 0,share INTEGER DEFAULT 0,bio TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS mailcodes(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,kind TEXT,email TEXT,expires INTEGER,code TEXT);
CREATE TABLE IF NOT EXISTS devices(key TEXT PRIMARY KEY REFERENCES sessions ON DELETE CASCADE,agent TEXT);
CREATE TABLE IF NOT EXISTS links(src TEXT REFERENCES accounts ON DELETE CASCADE,dst TEXT REFERENCES accounts ON DELETE CASCADE,PRIMARY KEY(src,dst));
CREATE TABLE IF NOT EXISTS site(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS apikeys(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,token TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS impressions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,chart TEXT NOT NULL,
  author TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  parent INTEGER REFERENCES impressions(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 200), at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS impressions_chart ON impressions(chart,parent,id);
CREATE INDEX IF NOT EXISTS impressions_author ON impressions(author);
CREATE INDEX IF NOT EXISTS impressions_parent ON impressions(parent);
CREATE TABLE IF NOT EXISTS impression_likes(
  post INTEGER NOT NULL REFERENCES impressions(id) ON DELETE CASCADE,
  account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,PRIMARY KEY(post,account));
CREATE INDEX IF NOT EXISTS impression_likes_account ON impression_likes(account);
CREATE INDEX IF NOT EXISTS incoming_links ON links(dst,src);
INSERT OR IGNORE INTO member(id) SELECT id FROM accounts;
DELETE FROM apikeys WHERE account IN (SELECT id FROM member WHERE blocked=1);
DELETE FROM mailcodes WHERE account IN (SELECT id FROM member WHERE blocked=1);
DELETE FROM sessions WHERE account IN (SELECT id FROM member WHERE blocked=1);`);
  const mail = !!(env.RESEND_API_KEY && env.MAIL_FROM);
  function identity(req: Request) {
    if (!session(req)) return;
    const u = db
      .prepare(
        "SELECT a.id,a.name,m.email,m.share,m.bio FROM accounts a JOIN member m ON m.id=a.id JOIN sessions s ON s.account=a.id WHERE s.key=? AND s.expires>? AND m.blocked=0",
      )
      .get(session(req), Date.now());
    if (u) return { ...u, id: String(u.id), name: String(u.name) };
  }
  function actor(req: Request) {
    const u = identity(req);
    if (!u) throw new InputError("请先登录。", 401);
    return u;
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
  registerAliases(app, db, identity, admin, throttle);
  // Reply threads are one level deep. Each indexed lookup reads a bounded page.
  const impressions = "/api/impressions/:id/:type/:index";
  function chartKey(req: Request) {
    const { id, type, index } = req.params;
    if (
      typeof id !== "string" ||
      !/^[1-9]\d*$/.test(id) ||
      (type !== "standard" && type !== "dx") ||
      typeof index !== "string" ||
      !/^\d+$/.test(index) ||
      !byId
        .get(Number(id))
        ?.difficulties[type].some((c) => String(c.difficulty) === index)
    )
      throw new InputError("没有此谱面。", 404);
    return scoreKey({ id: Number(id), type, index: Number(index) });
  }
  const posts = db.prepare(`SELECT p.id,p.parent,a.name,p.text,p.at,p.author,
      (SELECT count(*) FROM impression_likes l JOIN member m ON m.id=l.account
         WHERE l.post=p.id AND m.blocked=0) AS likes,
      EXISTS(SELECT 1 FROM impression_likes WHERE post=p.id AND account=?) AS liked
    FROM impressions p JOIN accounts a ON a.id=p.author JOIN member m ON m.id=p.author
    WHERE p.chart=? AND p.parent IS ? AND m.blocked=0 ORDER BY p.id DESC LIMIT ?`);
  app.get(impressions, throttle(60, 60_000), (req, res) => {
    const chart = chartKey(req),
      viewer = identity(req)?.id || "";
    const roots = posts.all(viewer, chart, null, 30);
    const rows = roots
      .flatMap((root) => [
        root,
        ...posts.all(viewer, chart, root.id, 5).reverse(),
      ])
      .map(({ author, liked, ...row }) => ({
        ...row,
        liked: !!liked,
        canDelete: author === viewer || admin(viewer),
      }));
    res.json({ logged: !!viewer, rows });
  });
  const targetPost = db.prepare(`SELECT p.author,p.parent FROM impressions p
    JOIN member m ON m.id=p.author LEFT JOIN impressions root ON root.id=p.parent
    LEFT JOIN member owner ON owner.id=root.author
    WHERE p.id=? AND p.chart=? AND m.blocked=0 AND (p.parent IS NULL OR owner.blocked=0)`);
  app.post(impressions, throttle(30, 60_000), json, (req, res) => {
    const { id } = actor(req),
      chart = chartKey(req);
    const { action, text, parent = null, id: post } = req.body || {};
    function findPost(n: number) {
      if (!Number.isSafeInteger(n) || n <= 0)
        throw new InputError("印象编号无效。");
      const row = targetPost.get(n, chart);
      if (!row) throw new InputError("印象不存在或已删除。", 404);
      return row;
    }
    if (action === "write") {
      const message = typeof text === "string" ? text.trim() : "";
      if (
        !message ||
        Array.from(message).length > 200 ||
        /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(message)
      )
        throw new InputError("请填写 1–200 个字符的谱面印象。");
      if (parent !== null && findPost(parent).parent !== null)
        throw new InputError("仅支持回复主贴。");
      db.prepare(
        "INSERT INTO impressions(chart,author,parent,text,at) VALUES(?,?,?,?,?)",
      ).run(chart, id, parent, message, new Date().toISOString());
    } else if (action === "like") {
      findPost(post);
      if (
        !db
          .prepare("DELETE FROM impression_likes WHERE post=? AND account=?")
          .run(post, id).changes
      )
        db.prepare(
          "INSERT INTO impression_likes(post,account) VALUES(?,?)",
        ).run(post, id);
    } else if (action === "delete") {
      if (findPost(post).author !== id && !admin(id))
        throw new InputError("无权删除这条印象。", 403);
      db.prepare("DELETE FROM impressions WHERE id=?").run(post);
    } else throw new InputError("未知操作。");
    res.json({ ok: true });
  });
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
  function invalidate(id: string, change: () => void) {
    db.exec("BEGIN IMMEDIATE");
    try {
      change();
      for (const table of ["sessions", "apikeys", "mailcodes"])
        db.prepare("DELETE FROM " + table + " WHERE account=?").run(id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function password(id: string, salt: string, key: Buffer) {
    invalidate(id, () => {
      db.prepare("UPDATE accounts SET salt=?,hash=? WHERE id=?").run(
        salt,
        key,
        id,
      );
    });
  }
  const recoveryLimit = throttle(),
    sensitiveLimit = throttle(),
    socialLimit = throttle(60, 60_000);
  const securityLimit: RequestHandler = (req, res, next) => {
    const action = String(req.params.action);
    const limiter = ["friend", "remove", "profile"].includes(action)
      ? socialLimit
      : ["recover", "reset"].includes(action)
        ? recoveryLimit
        : sensitiveLimit;
    return limiter(req, res, next);
  };
  app.post("/api/security/:action", securityLimit, json, async (req, res) => {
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
  app.get("/api/v1/scores/:source", throttle(60, 60_000), (req, res) => {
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
  app.get("/api/board", socialLimit, (req, res) => {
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
  app.post("/api/battle", socialLimit, json, (req, res) => {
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
  app.post("/api/admin", throttle(60, 60_000), json, (req, res) => {
    if (!admin(actor(req).id)) throw new InputError("无管理员权限", 403);
    const b = req.body || {};
    if (b.action === "block" && b.id !== env.ADMIN_ACCOUNT_ID) {
      if (typeof b.block !== "boolean" || typeof b.id !== "string")
        throw new InputError("账号或封禁状态无效");
      const update = () =>
        db
          .prepare("UPDATE member SET blocked=? WHERE id=?")
          .run(b.block ? 1 : 0, b.id);
      if (b.block) invalidate(b.id, update);
      else update();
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
