import { setGlobalProxyFromEnv } from "node:http";
if (process.env.HTTPS_PROXY) setGlobalProxyFromEnv();
import { readFileSync, writeFileSync } from "node:fs";
const input = process.argv[2];
const stats = input
  ? JSON.parse(readFileSync(input, "utf8"))
  : await (
      await fetch("https://www.diving-fish.com/api/maimaidxprober/chart_stats")
    ).json();
const values = {};
for (const [id, rows] of Object.entries(stats.charts)) {
  const fit = rows.map((r) =>
    r?.fit_diff > 0 ? +r.fit_diff.toFixed(6) : null,
  );
  if (fit.some(Boolean)) values[id] = fit;
}
if (Object.keys(values).length < 500) throw Error("Incomplete chart stats");
writeFileSync(
  "src/fit.json",
  JSON.stringify({ date: new Date().toISOString().slice(0, 10), values }),
);
