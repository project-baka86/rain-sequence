import express, {
  type Express,
  type Request,
  type RequestHandler,
} from "express";
import type { DatabaseSync } from "node:sqlite";
import { normalize } from "../shared/model.ts";
import { byId, InputError } from "./charts.ts";

export function registerAliases(
  app: Express,
  db: DatabaseSync,
  identity: (req: Request) => { id: string } | undefined,
  admin: (id: string) => boolean,
  throttle: (limit: number, windowMs: number) => RequestHandler,
) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS alias_proposals(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    songId INTEGER NOT NULL,
    author TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    alias TEXT NOT NULL CHECK(length(alias) BETWEEN 1 AND 32),
    normalized TEXT NOT NULL,
    UNIQUE(songId,normalized)
 );
 CREATE INDEX IF NOT EXISTS alias_author ON alias_proposals(author);
 CREATE TABLE IF NOT EXISTS alias_votes(
    proposal INTEGER NOT NULL REFERENCES alias_proposals(id) ON DELETE CASCADE,
    account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    PRIMARY KEY(proposal,account)
 );
 CREATE INDEX IF NOT EXISTS alias_voter ON alias_votes(account);
 `);
  // A proposal starts with its author's vote. Acceptance follows the live count.
  const list = db.prepare(`SELECT p.id,p.songId,p.alias,p.author,
    (SELECT count(*) FROM alias_votes v JOIN member voter ON voter.id=v.account
       WHERE v.proposal=p.id AND voter.blocked=0) AS votes,
    EXISTS(SELECT 1 FROM alias_votes WHERE proposal=p.id AND account=?) AS voted
    FROM alias_proposals p JOIN member a ON a.id=p.author
    WHERE a.blocked=0 ORDER BY p.id DESC`);
  const find = db.prepare(
    `SELECT p.author,p.songId FROM alias_proposals p JOIN member a ON a.id=p.author WHERE p.id=? AND a.blocked=0`,
  );
  const propose = db.prepare(
    "INSERT INTO alias_proposals(songId,author,alias,normalized) VALUES(?,?,?,?) ON CONFLICT(songId,normalized) DO NOTHING",
  );
  const vote = db.prepare(
    "INSERT INTO alias_votes(proposal,account) VALUES(?,?)",
  );
  const unvote = db.prepare(
    "DELETE FROM alias_votes WHERE proposal=? AND account=?",
  );
  const remove = db.prepare("DELETE FROM alias_proposals WHERE id=?");
  app.get("/api/aliases", throttle(60, 60_000), (req, res) => {
    const viewer = identity(req)?.id || "";
    const rows = list
      .all(viewer)
      .filter((r) => byId.has(Number(r.songId)))
      .map(({ author, votes, voted, ...r }) => ({
        ...r,
        votes: Number(votes),
        voted: !!voted,
        accepted: Number(votes) >= 3,
        canDelete: viewer === author || admin(viewer),
      }));
    res.json({ logged: !!viewer, rows });
  });
  app.post(
    "/api/aliases",
    throttle(30, 60_000),
    express.json({ limit: "2kb" }),
    (req, res) => {
      const actor = identity(req)?.id;
      if (!actor) throw new InputError("请先登录。", 401);
      const { action, id, songId, alias } = req.body || {};
      if (action === "propose") {
        const song = Number.isSafeInteger(songId) && byId.get(songId);
        if (!song) throw new InputError("没有此曲目。", 404);
        const name = typeof alias === "string" ? alias.trim() : "";
        if (
          !name ||
          Array.from(name).length > 32 ||
          /[\p{Cc}\p{Cf}]/u.test(name)
        )
          throw new InputError("请填写 1–32 个字符的别名。");
        const normalized = normalize(name);
        if (
          !normalized ||
          [song.title, ...(song.aliases || [])].some(
            (x) => normalize(x) === normalized,
          )
        )
          throw new InputError("曲库已收录该名称。", 409);
        db.exec("BEGIN IMMEDIATE");
        try {
          const added = propose.run(song.id, actor, name, normalized);
          if (!added.changes) throw new InputError("已有相同别名提案。", 409);
          vote.run(added.lastInsertRowid, actor);
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      } else if (action === "vote" || action === "delete") {
        const target = Number.isSafeInteger(id) && id > 0 && find.get(id);
        if (!target || !byId.has(Number(target.songId)))
          throw new InputError("没有此提案。", 404);
        if (action === "delete") {
          if (target.author !== actor && !admin(actor))
            throw new InputError("无权删除此提案。", 403);
          remove.run(id);
        } else if (!unvote.run(id, actor).changes) vote.run(id, actor);
      } else throw new InputError("未知操作。");
      res.json({ ok: true });
    },
  );
}
