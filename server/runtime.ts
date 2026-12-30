import { existsSync, mkdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

export function config(env: NodeJS.ProcessEnv) {
  function integer(key: string, fallback: number, max: number) {
    const value = env[key];
    if (!value) return fallback;
    if (!/^\d+$/.test(value) || Number(value) > max)
      throw Error("Invalid " + key);
    return Number(value);
  }
  for (const key of ["AUTO_BACKUP", "TRUST_CADDY"]) {
    if (env[key] && !["0", "1"].includes(env[key]!))
      throw Error("Invalid " + key);
  }
  const port = integer("PORT", 3000, 65535);
  if (!port) throw Error("Invalid PORT");
  const historyLimit = integer(
    "UPLOAD_HISTORY_LIMIT",
    0,
    Number.MAX_SAFE_INTEGER,
  );
  for (const [a, b] of [
    ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET"],
    ["RESEND_API_KEY", "MAIL_FROM"],
    ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
  ]) {
    if (!!env[a]?.trim() !== !!env[b]?.trim())
      throw Error("Configure both " + a + " and " + b);
  }
  const origin = env.OAUTH_ORIGIN?.replace(/\/$/, "");
  if (origin) {
    if (!URL.canParse(origin)) throw Error("Invalid OAUTH_ORIGIN");
    const url = new URL(origin);
    if (
      url.origin !== origin ||
      !(
        url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      )
    )
      throw Error("Expected HTTPS OAUTH_ORIGIN or local HTTP");
  }
  for (const provider of ["LXNS", "DF", "GITHUB"]) {
    if (
      (env[provider + "_CLIENT_SECRET"] && !env[provider + "_CLIENT_ID"]) ||
      (env[provider + "_CLIENT_ID"] && !origin)
    )
      throw Error("Incomplete " + provider + " OAuth configuration");
  }
  return { port, historyLimit, dataDir: resolve(env.MAI_DATA_DIR || "data") };
}

export function prepareData(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const files = ["profiles.sqlite", "accounts.sqlite"].map((name) =>
    resolve(dir, name),
  );
  // Never silently replace one missing database with an empty one.
  if (
    files.some(existsSync) &&
    !files.every(
      (file) =>
        existsSync(file) && statSync(file).isFile() && statSync(file).size > 0,
    )
  )
    throw Error(
      "Incomplete SQLite data directory. Check volume or restore both databases.",
    );
}
