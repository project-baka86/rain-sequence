import { readFileSync } from "node:fs";
import type { Song } from "../shared/model.ts";
import { createLibrary } from "../shared/library.ts";
export { InputError } from "../shared/library.ts";
export const songs: Song[] = JSON.parse(
  readFileSync(new URL("./songs.json", import.meta.url), "utf8"),
);
const circle = Date.now() >= Date.parse("2026-12-16T07:00:00+08:00");
for (const song of songs)
  for (const d of [...song.difficulties.dx, ...song.difficulties.standard]) {
    if (circle && d.after) d.level_value = d.after;
    if (song.id < 100000 && d.level_value >= 7)
      d.level =
        Math.floor(d.level_value) +
        (Math.round(d.level_value * 10) % 10 >= 6 ? "+" : "");
  }
export const newVersion = Number(
  process.env.MAI_VERSION || (circle ? 25500 : 25000),
);
export const {
  byId,
  findSong,
  makeScore,
  profile,
  bestScores,
  readScore,
  parseScores,
  mergeArchive,
} = createLibrary(songs, newVersion);
