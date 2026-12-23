import { batch, type Batch } from "../shared/uploads.ts";
import { DatabaseSync } from "node:sqlite";
import type { Profile, Score } from "../shared/model.ts";
import { mergeArchive } from "./charts.ts";

export type ArchiveSource = "adx" | "local";
export function openArchive(path: string) {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS archives(owner TEXT,source TEXT,profile TEXT NOT NULL, PRIMARY KEY(owner,source))",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS uploads(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT NOT NULL,source TEXT NOT NULL,at TEXT NOT NULL,count INTEGER,added INTEGER,improved INTEGER,items TEXT NOT NULL); CREATE INDEX IF NOT EXISTS by_owner ON uploads(owner,id)",
  );
  function record(owner: string, b: Batch) {
    db.prepare(
      "INSERT INTO uploads(owner,source,at,count,added,improved,items) VALUES(?,?,?,?,?,?,?)",
    ).run(
      owner,
      b.source,
      b.at,
      b.count,
      b.added,
      b.improved,
      JSON.stringify(b.items),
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
        batch(source, rows, previous?.scores ?? [], result.updated),
      );
    });
    return result;
  }
  return {
    read,
    merge,
    record,
    history: (owner: string, before: number) =>
      db
        .prepare(
          "SELECT id,source,at,count,added,improved FROM uploads WHERE owner=? AND id<? ORDER BY id DESC LIMIT 25",
        )
        .all(owner, before),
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
    check: () => db.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get(),
    close: () => db.close(),
  };
}
