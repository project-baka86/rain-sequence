import { setGlobalProxyFromEnv } from "node:http";
if (process.env.HTTPS_PROXY) setGlobalProxyFromEnv();
import { readdirSync, statSync } from "node:fs";
const base = process.argv[2] || "http://127.0.0.1:3000";
const check = async (url, json = false) => {
  try {
    const r = await fetch(url, {
      method: json ? "GET" : "HEAD",
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    if (!r.ok || (json && !(await r.json()).ok)) throw Error();
    console.log("OK", url);
  } catch {
    console.error("Failed", url);
    process.exitCode = 1;
  }
};
for (const dir of ["public/jackets", "public/ratings"]) {
  const names = readdirSync(dir);
  if (!names.length || names.some((f) => !statSync(dir + "/" + f).size))
    throw Error("Missing assets " + dir);
}
await check(new URL("/healthz", base).href, true);
await check(
  "https://raincore1115.github.io/Maimai-Chart-Preview/data/catalog.json",
);
await check("https://assets2.lxns.net/maimai/jacket/47.png");
