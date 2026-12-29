import { batch, type Batch } from "../shared/uploads.ts";
import { DatabaseSync } from "node:sqlite";
import type { Profile, Score } from "../shared/model.ts";
import { mergeArchive, InputError } from "./charts.ts";

type HistoryFilters = { source?: string; from?: string; to?: string };
export type ArchiveSource = "adx" | "local";
export function openArchive(path: string) {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;CREATE TABLE IF NOT EXISTS archives(owner TEXT,source TEXT,profile TEXT NOT NULL, PRIMARY KEY(owner,source))",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS uploads(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT NOT NULL,source TEXT NOT NULL,at TEXT NOT NULL,count INTEGER,added INTEGER,improved INTEGER,items TEXT NOT NULL); CREATE INDEX IF NOT EXISTS by_owner ON uploads(owner,id)",
  );
  if (
    !db
      .prepare("PRAGMA table_info(uploads)")
      .all()
      .some((x) => x.name === "delta")
  )
    db.exec("ALTER TABLE uploads ADD COLUMN delta INTEGER");
  db.exec(
    "CREATE INDEX IF NOT EXISTS uploads_by_date ON uploads(owner,at); CREATE INDEX IF NOT EXISTS uploads_by_source ON uploads(owner,source,id)",
  );
  function historyPage(
    owner: string,
    before: number,
    { source, from, to }: HistoryFilters = {},
  ) {
    const terms = ["owner=?", "id<?"];
    if (!Number.isSafeInteger(before) || before <= 0)
      throw new InputError("上传记录游标无效。");
    const params: (string | number)[] = [owner, before];
    if (source) {
      terms.push("source=?");
      params.push(source);
    }
    function iso(value: string) {
      const date = new Date(value);
      if (!Number.isFinite(+date)) throw new InputError("上传时间无效。");
      return date.toISOString();
    }
    if (from) {
      terms.push("at>=?");
      params.push(iso(from));
    }
    if (to) {
      terms.push("at<?");
      params.push(iso(to));
    }
    if (from && to && Date.parse(from) >= Date.parse(to))
      throw new InputError("上传时间范围无效。");
    const rows = db
      .prepare(
        `SELECT id,source,at,count,added,improved,delta FROM uploads WHERE ${terms.join(" AND ")} ORDER BY id DESC LIMIT 26`,
      )
      .all(...params);
    return { rows: rows.slice(0, 25), more: rows.length > 25 };
  }
  function record(owner: string, b: Batch) {
    db.prepare(
      "INSERT INTO uploads(owner,source,at,count,added,improved,items,delta) VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      owner,
      b.source,
      b.at,
      b.count,
      b.added,
      b.improved,
      JSON.stringify(b.items),
      b.delta,
    );
  }
  function atomic(fn: () => void) {
    db.exec("BEGIN IMMEDIATE");
    try {
      fn();
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const get = db.prepare(
    "SELECT profile FROM archives WHERE owner=? AND source=?",
  );
  const put = db.prepare("INSERT OR REPLACE INTO archives VALUES (?,?,?)");
  const del = db.prepare("DELETE FROM archives WHERE owner=? AND source=?");
  function read(owner: string, source: ArchiveSource): Profile | undefined {
    const record = get.get(owner, source);
    if (record) return JSON.parse(String(record.profile));
  }
  function merge(
    owner: string,
    source: ArchiveSource,
    rows: Score[],
    name: string,
  ) {
    const previous = read(owner, source);
    const result = mergeArchive(source, rows, name, previous);
    atomic(() => {
      put.run(owner, source, JSON.stringify(result));
      record(
        owner,
        batch(
          source,
          rows,
          previous?.scores ?? [],
          result.updated,
          result.rating - (previous?.rating || 0),
        ),
      );
    });
    return result;
  }
  return {
    read,
    merge,
    record,
    usage: (owner: string) =>
      db
        .prepare(
          "SELECT count(*) AS batches,coalesce(sum(length(cast(items as blob))),0) AS bytes FROM uploads WHERE owner=?",
        )
        .get(owner)!,
    changes: (owner: string, source: string, from: string, to: string) =>
      db
        .prepare(
          "SELECT sum(delta) AS gain,sum(improved) AS improved,sum(added) AS added,count(*) AS batches FROM uploads WHERE owner=? AND source=? AND at>=? AND at<? AND delta IS NOT NULL",
        )
        .get(owner, source, from, to),
    historyPage,
    history: (owner: string, before: number, filters?: HistoryFilters) =>
      historyPage(owner, before, filters).rows,
    detail(owner: string, id: number) {
      const row = db
        .prepare("SELECT items FROM uploads WHERE owner=? AND id=?")
        .get(owner, id);
      return row ? JSON.parse(String(row.items)) : null;
    },
    remove: (owner: string, source: ArchiveSource) =>
      atomic(() => {
        del.run(owner, source);
        db.prepare("DELETE FROM uploads WHERE owner=? AND source=?").run(
          owner,
          source,
        );
      }),
    track: (
      owner: string,
      id: number,
      type: string,
      index: number,
      source?: Batch["source"],
    ) =>
      db
        .prepare(
          `
        WITH recent AS (
          SELECT source,at,items,id FROM uploads
          WHERE owner=? ${source ? "AND source=?" : ""}
          ORDER BY id DESC LIMIT 100
        )
        SELECT u.source,u.at,json_extract(j.value,'$.time') AS time,
               json_extract(j.value,'$.timeSource') AS timeSource,
               json_extract(j.value,'$.achievement') AS achievement
        FROM recent u,json_each(u.items) j
        WHERE json_extract(j.value,'$.id')=? AND json_extract(j.value,'$.type')=?
          AND json_extract(j.value,'$.index')=? ORDER BY u.id DESC
      `,
        )
        .all(owner, ...(source ? [source] : []), id, type, index),
    dropBatch: (owner: string, id: number) =>
      db.prepare("DELETE FROM uploads WHERE owner=? AND id=?").run(owner, id),
    purge: (owner: string) =>
      atomic(() => {
        db.prepare("DELETE FROM archives WHERE owner=?").run(owner);
        db.prepare("DELETE FROM uploads WHERE owner=?").run(owner);
      }),
    check: () => db.prepare("SELECT 1 FROM archives LIMIT 1").get(),
    close: () => db.close(),
  };
}
