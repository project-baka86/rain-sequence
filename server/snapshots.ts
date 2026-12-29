import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
const run = promisify(execFile);

// Run the SQLite copy and integrity check outside the HTTP event loop.
export async function snapshotIfDue(data: string, backups: string) {
  const today = new Date().toISOString().slice(0, 10);
  const entries = await readdir(backups, { withFileTypes: true });
  if (
    entries.some(
      (e) =>
        e.isDirectory() &&
        e.name.startsWith(today + "T") &&
        /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(e.name),
    )
  )
    return;
  const { stdout } = await run(
    process.execPath,
    [join(import.meta.dirname, "backup.mjs")],
    {
      env: { MAI_DATA_DIR: data, BACKUP_DIR: backups },
    },
  );
  return stdout.trim();
}

export function scheduleBackups(data: string, backups: string) {
  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      const name = await snapshotIfDue(data, backups);
      if (name) console.log("Verified SQLite snapshot", name);
    } catch {
      console.error(
        "Quartz backup failed. Check backup volume permissions, space and database integrity. Retrying in one hour.",
      );
    } finally {
      running = false;
    }
  };
  void check();
  return setInterval(check, 3600000).unref();
}
