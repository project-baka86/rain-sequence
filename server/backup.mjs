import { DatabaseSync, backup } from "node:sqlite";
import {
  mkdirSync,
  renameSync,
  readdirSync,
  rmSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
process.umask(0o077);
const dir = process.env.MAI_DATA_DIR || "data",
  root = process.env.BACKUP_DIR || "/app/backups";
const files = ["accounts.sqlite", "profiles.sqlite"];
const restore = process.argv[2] === "restore";
const name = restore
  ? process.argv[3]
  : new Date().toISOString().replace(/:/g, "-");
const valid = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/;
if (!valid.test(name)) throw Error("Invalid snapshot name");
const target = join(root, name),
  tmp = join(restore ? dir : root, ".stage-" + randomUUID());
if (restore && readdirSync(dir).length)
  throw Error("Restore requires an empty data volume");
mkdirSync(tmp, { recursive: true });
try {
  for (const file of files) {
    const source = join(restore ? target : dir, file);
    if (!existsSync(source)) throw Error("Missing database " + file);
    const db = new DatabaseSync(source, { readOnly: true });
    const out = join(tmp, file);
    try {
      await backup(db, out);
    } finally {
      db.close();
    }
    const copy = new DatabaseSync(out);
    try {
      if (file === "accounts.sqlite")
        copy.exec(
          "DELETE FROM sessions; " +
            ["mailcodes", "apikeys", "spaces"]
              .filter((t) =>
                copy
                  .prepare("SELECT name FROM sqlite_schema WHERE name=?")
                  .get(t),
              )
              .map((t) => "DELETE FROM " + t + ";")
              .join("") +
            " VACUUM; SELECT id FROM accounts LIMIT 1",
        );
      else copy.exec("SELECT owner FROM archives LIMIT 1");
      if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
        throw Error("Database check failed");
    } finally {
      copy.close();
    }
  }
  if (restore) {
    for (const file of files) renameSync(join(tmp, file), join(dir, file));
  } else {
    renameSync(tmp, target);
    for (const item of readdirSync(root)
      .filter((x) => valid.test(x))
      .sort()
      .slice(0, -14))
      rmSync(join(root, item), { recursive: true });
  }
  console.log(name);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
