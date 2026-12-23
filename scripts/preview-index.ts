import { readFileSync, writeFileSync } from "node:fs";
import { setGlobalProxyFromEnv } from "node:http";
import { songs } from "../server/charts.ts";
if (process.env.HTTPS_PROXY) setGlobalProxyFromEnv();
const url =
  "https://raincore1115.github.io/Maimai-Chart-Preview/data/catalog.json";
const json = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], "utf8"))
  : await fetch(url, { signal: AbortSignal.timeout(45000) }).then((r) =>
      r.json(),
    );
const catalog = new Map<
  number,
  { difficulties: Record<string, { difficulty: number }[]> }
>(json.songs.map((s: { id: number }) => [s.id, s]));
// Keep just the available difficulties for each chart file. Utage uses its own ID.
const index: Record<number, number[]> = {};
let total = 0,
  count = 0;
for (const song of songs) {
  const other = catalog.get(song.id);
  if (!other) continue;
  let matched = false;
  for (const type of ["dx", "standard"] as const) {
    const kind = song.id >= 100000 ? "utage" : type;
    const available = other.difficulties[kind];
    if (!available?.length) continue;
    const levels = song.difficulties[type]
      .filter((d) => available.some((e) => e.difficulty === d.difficulty))
      .map((d) => d.difficulty);
    if (!levels.length) continue;
    index[kind === "dx" ? song.id + 10000 : song.id] = levels;
    total += levels.length;
    matched = true;
  }
  if (matched) count++;
}
if (count < 1000) throw Error("预览目录不完整");
writeFileSync("src/preview-index.json", JSON.stringify(index));
console.log(count, "首曲目，", total, "张谱面");
