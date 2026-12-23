import { DatabaseSync } from "node:sqlite";
import type { Profile, Score } from "../shared/model.ts";
import { mergeArchive } from "./charts.ts";

export type ArchiveSource = "adx" | "local";
export function openArchive(path: string) {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS archives(owner TEXT,source TEXT,profile TEXT NOT NULL, PRIMARY KEY(owner,source))",
  );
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
    put.run(owner, source, JSON.stringify(result));
    return result;
  }
  return {
    read,
    merge,
    remove: (owner: string, source: ArchiveSource) => del.run(owner, source),
    close: () => db.close(),
  };
}
