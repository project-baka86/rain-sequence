import { songs, byId, makeScore, bestScores, profile } from "../server/charts.ts";
import type { Score, ChartType } from "../shared/model.ts";
export function sample() {
  const now = Date.now();
  const ago = (minutes: number) =>
    new Date(now - minutes * 60000).toISOString();
  const played: [number, number, number, string, number][] = [
    [1516, 3, 100.8321, "fcp", 8],
    [1687, 3, 100.4276, "fc", 13],
    [1663, 4, 99.8712, "", 18],
    [834, 3, 100.6154, "fc", 39],
    [1554, 3, 99.3487, "", 45],
    [1379, 3, 100.1073, "fcp", 51],
    [363, 3, 100.9217, "ap", 1517],
    [1662, 3, 99.7116, "", 1523],
    [1612, 3, 98.3129, "", 1529],
    [1491, 3, 100.7534, "fc", 1634],
  ];
  const recent = played.map(([id, index, achievement, fc, m]) => {
    const song = byId.get(id)!;
    return makeScore(
      song,
      song.difficulties.dx.length ? "dx" : "standard",
      index,
      achievement,
      { time: ago(m), dx: 2100 + (id % 1100), fc, fs: m === 13 ? "fs" : "" },
    );
  });
  const list: Score[] = [];
  let seed = 74123;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (const song of songs) {
    for (const type of ["standard", "dx"] as ChartType[]) {
      const d = song.difficulties[type][3];
      if (
        !d?.native ||
        random() > 0.81 ||
        played.some((row) => row[0] === song.id)
      )
        continue;
      const v = Number((101 - 5.2 * random() ** 2.1).toFixed(4));
      list.push(
        makeScore(song, type, 3, v, {
          time: ago(Math.round(3000 + random() * 360000)),
          dx: 1450 + Math.floor(random() * 1700),
          fc: v > 100.92 ? "ap" : v > 100.61 ? "fcp" : v > 99.4 ? "fc" : "",
        }),
      );
    }
  }
  const data = profile({
    name: "Mizuki",
    code: "103826572019486",
    source: "local",
    scores: bestScores([...list, ...recent]),
    recent,
    rank: "十段",
    className: "B5",
  });
  const delta = [
    324, 321, 289, 285, 293, 268, 265, 257, 205, 201, 191, 210, 204, 178, 157,
    166, 152, 142, 143, 101, 88, 90, 95, 62, 63, 44, 46, 37, 31, 0,
  ];
  data.trend = Array.from({ length: 90 }, (_, i) => ({
    date: ago((89 - i) * 1440).slice(0, 10),
    total:
      data.rating -
      (i < 60 ? Math.round(340 + (60 - i) * 6 + random() * 41) : delta[i - 60]),
  }));
  return data;
}
