import { readFileSync, writeFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { normalize } from "../shared/model.ts";
import type { Chart, Song, ChartType } from "../shared/model.ts";
import { setGlobalProxyFromEnv } from "node:http";
if (process.env.HTTPS_PROXY) setGlobalProxyFromEnv();
async function get(file: string, url: string) {
  if (process.argv[2])
    return JSON.parse(readFileSync(process.argv[2] + "/" + file, "utf8"));
  const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw Error("下载曲库失败 " + file);
  return r.json();
}
const [fish, lx, m, ot, a] = await Promise.all([
  get(
    "dfmaimmusic_data",
    "https://maimai.diving-fish.com/api/maimaidxprober/music_data",
  ),
  get("songs.json", "https://maimai.lxns.net/api/v0/maimai/song/list"),
  get("miruku.json", "https://miruku.dxrating.net/api/v1/dxdata"),
  get(
    "otoge.json",
    "https://cnb.cool/project-baka86/otoge-db/-/git/raw/main/maimai/data/music-id-map.json",
  ),
  get("aliases.json", "https://maimai.lxns.net/api/v0/maimai/alias/list"),
]);
if (m.schemaVersion !== 1) throw Error("Miruku 版本不符");
const library = new Map<number, Song>();
const base = (id: number) => (id > 10000 && id < 20000 ? id - 10000 : id);
function add(
  id: number,
  title: string,
  artist: string,
  bpm: number,
  genre: string,
) {
  id = base(id);
  if (!library.has(id))
    library.set(id, {
      id,
      title,
      artist,
      bpm,
      genre,
      aliases: [],
      difficulties: { dx: [], standard: [] },
    });
  return library.get(id)!;
}
function ver(name: string) {
  return name.endsWith("MAGiCAL")
    ? 27000
    : name.includes("CiRCLE")
      ? 26000
      : name.includes("PRiSM PLUS")
        ? 25500
        : name.includes("PRiSM")
          ? 25000
          : 10000;
}
for (const r of fish) {
  const i = r.basic_info,
    s = add(+r.id, r.title, i.artist, i.bpm, i.genre);
  s.difficulties[r.type === "DX" ? "dx" : "standard"] = r.ds.map(
    (ds: number, j: number) => ({
      difficulty: j,
      level: r.level[j],
      level_value: ds,
      native: ds,
      charter: r.charts[j]?.charter,
      notes: r.charts[j]?.notes,
      version: ver(i.from),
      origin: "水鱼",
    }),
  );
}
for (const r of lx.songs) {
  const s = add(r.id, r.title, r.artist, r.bpm, r.genre);
  for (const t of ["dx", "standard"] as const) {
    for (const d of r.difficulties[t].concat(
      t === "dx" ? r.difficulties.utage || [] : [],
    )) {
      const found = s.difficulties[t].find(
        (c) => c.difficulty === d.difficulty,
      );
      if (found && found.native) {
        found.version = d.version;
        if (!found.charter || found.charter === "-")
          found.charter = d.note_designer;
        continue;
      }
      const c = {
        difficulty: d.difficulty,
        level: d.level,
        level_value: d.level_value,
        native: d.level_value,
        version: d.version,
        origin: "落雪",
        charter: d.note_designer,
      };
      if (found) Object.assign(found, c);
      else s.difficulties[t].push(c);
    }
  }
}
const native = library.size;
const ids = new Map<string, Set<number>>(),
  aliases = new Map<string, string[]>();
for (const item of a.aliases)
  library.get(base(item.song_id))?.aliases?.push(...item.aliases);
for (const row of m.aliases) {
  const names = aliases.get(row.song_id) || [];
  names.push(row.name);
  aliases.set(row.song_id, names);
}
const key = (r: any, t: string) =>
  normalize(r.title) + "|" + normalize(r.artist) + "|" + t;
for (const r of ot.songs)
  for (const t of ["DX", "SD"])
    if (r[t]) {
      const k = key(r, t),
        set = ids.get(k) || new Set<number>();
      set.add(r[t]);
      ids.set(k, set);
    }
const versions = m.versions.map((v: any) => v.version);
writeFileSync(
  "shared/editions.ts",
  "export const editions: string[] = " +
    JSON.stringify(versions, null, 2) +
    ";\n",
);
const temporary = new Map<string, number>();
for (const song of m.songs) {
  for (const d of song.sheets) {
    if (!d.serverIds.length) continue;
    const party = d.type.startsWith("utage");
    const t: ChartType = d.type === "std" ? "standard" : "dx";
    const index = party
      ? 0
      : ["basic", "advanced", "expert", "master", "remaster"].indexOf(
          d.difficulty,
        );
    if (index < 0) continue;
    const choices = ids.get(key(song, t === "dx" ? "DX" : "SD"));
    let id = d.internalId || (choices?.size === 1 ? [...choices][0] : 0);
    if (!id) {
      if (party) continue;
      const k = song.id + t;
      if (!temporary.has(k)) {
        let next = 50000 + (crc32(k) % 50000);
        while (library.has(next)) next = 50000 + ((next + 1) % 50000);
        temporary.set(k, next);
      }
      id = temporary.get(k)!;
    }
    const s = add(id, song.title, song.artist, song.bpm || 0, song.category);
    if (normalize(s.title) !== normalize(song.title)) continue;
    s.aliases = [
      ...new Set([...(s.aliases || []), ...(aliases.get(song.id) || [])]),
    ];
    const list = s.difficulties[t];
    let existing = list.find((c) => c.difficulty === index);
    if (!existing) {
      const chart: Chart = {
        difficulty: index,
        level: d.level,
        level_value: d.internalLevelValue,
        version: ver(d.version),
        origin: "Miruku",
        jp: d.version,
      };
      list.push(chart);
      existing = chart;
    } else {
      existing.jp = d.version;
      if (party) continue;
      const v = d.multiverInternalLevelValue || {};
      const after =
        d.serverOverrides?.cn?.levelValue || v["CiRCLE PLUS"] || v.CiRCLE;
      const before =
        v["PRiSM PLUS"] ||
        (after
          ? versions
              .slice(0, versions.indexOf("PRiSM PLUS") + 1)
              .reverse()
              .map((n: string) => v[n])
              .find((x: number) => x > 0)
          : undefined) ||
        (!Object.keys(v).length ? d.internalLevelValue : null);
      if (before > 0) existing.level_value = before;
      if (after > 0) existing.after = after;
    }
    if (!existing.charter || existing.charter === "-")
      existing.charter = d.noteDesigner;
    const n = d.noteCounts;
    if (!existing.notes && n && n.total > 0)
      existing.notes = [n.tap, n.hold, n.slide, n.touch ?? 0, n.break];
    existing.editions = versions.map((v: string) => {
      const n = d.multiverInternalLevelValue?.[v];
      return Number.isFinite(n) && n > 0 ? n : null;
    });
    if (!existing.editions?.some(Boolean)) delete existing.editions;
    const history: [string, number][] = [];
    for (const version of versions) {
      const value = d.multiverInternalLevelValue?.[version];
      if (Number.isFinite(value) && value > 0 && history.at(-1)?.[1] !== value)
        history.push([version, value]);
    }
    if (history.length > 1) existing.history = history;
  }
}
const songs = [...library.values()].filter(
  (s) => s.difficulties.dx.length || s.difficulties.standard.length,
);
if (songs.length < 1500) throw Error("曲库不完整");
const active = new Set<string>();
for (const r of lx.songs)
  for (const t of ["standard", "dx"])
    for (const d of r.difficulties[t])
      active.add([r.id, t, d.difficulty].join("/"));
if (active.size < 4000) throw Error("落雪在库列表不完整");
const inactive = songs.flatMap((s) =>
  (["standard", "dx"] as const).flatMap((t) =>
    s.difficulties[t]
      .filter((d) => d.native)
      .map((d) => [s.id, t, d.difficulty].join("/"))
      .filter((k) => !active.has(k)),
  ),
);
writeFileSync("src/inactive.json", JSON.stringify(inactive));
writeFileSync("server/songs.json", JSON.stringify(songs));
console.log({ native, total: songs.length, temporary: temporary.size });
