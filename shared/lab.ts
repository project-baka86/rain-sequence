import {
  scoreKey,
  type Profile,
  type Song,
  type ChartType,
  type Chart,
} from "./model.ts";
export function noteStats(notes?: number[]) {
  if (
    !notes ||
    ![4, 5].includes(notes.length) ||
    notes.some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    return;
  const [tap, hold, slide, touch, br] =
    notes.length === 4 ? [...notes.slice(0, 3), 0, notes[3]] : notes;
  const units = tap + 2 * hold + 3 * slide + touch + 5 * br;
  if (!units) return;
  const dx = (tap + hold + slide + touch + br) * 3;
  return {
    tap,
    hold,
    slide,
    touch,
    br,
    dx,
    great: 20 / units,
    ceiling: br ? 101 : 100,
  };
}
export type Row = {
  song: Song;
  chart: Chart;
  id: number;
  index: number;
  type: ChartType;
};
export function sheets(catalog: Song[]) {
  return catalog
    .filter((s) => s.id < 100000)
    .flatMap((song) =>
      (["dx", "standard"] as const).flatMap((type) =>
        song.difficulties[type].map((chart) => ({
          song,
          chart,
          id: song.id,
          type,
          index: chart.difficulty,
        })),
      ),
    );
}
export function draw(pool: Row[], size: number, random = Math.random) {
  const items = pool.slice(),
    chosen: Row[] = [],
    used = new Set<number>();
  while (chosen.length < size && items.length) {
    const i = Math.floor(random() * items.length),
      entry = items[i];
    items[i] = items[items.length - 1];
    items.pop();
    if (used.has(entry.id)) continue;
    used.add(entry.id);
    chosen.push(entry);
  }
  return chosen;
}
// Prefer different songs even when the previous song has other eligible charts.
export function redraw(
  pool: Row[],
  size: number,
  previous: Set<number>,
  random = Math.random,
) {
  if (!previous.size) return draw(pool, size, random);
  const fresh = draw(
    pool.filter((r) => !previous.has(r.id)),
    size,
    random,
  );
  if (fresh.length === size) return fresh;
  return fresh.concat(
    draw(
      pool.filter((r) => previous.has(r.id)),
      size - fresh.length,
      random,
    ),
  );
}
export function resolveRoute(
  p: Profile,
  items: { key: string; target: number; fresh: boolean }[],
) {
  const scores = new Map(p.scores.map((s) => [scoreKey(s), s]));
  return items.flatMap(({ key, target, fresh }) => {
    const s = scores.get(key);
    if (!s || !Number.isFinite(target) || target < 0 || target > 100.5)
      return [];
    return [
      {
        s,
        target,
        fresh: p.source === "adx" ? fresh : s.isNew,
        done: s.achievement >= target,
      },
    ];
  });
}
export function period(mode: string, year: number, now = new Date()) {
  const y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate();
  if (mode === "年度报告")
    return [new Date(year, 0, 1), new Date(year + 1, 0, 1)];
  if (mode === "月报") return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  const start = d - ((now.getDay() + 6) % 7);
  if (mode === "周报")
    return [new Date(y, m, start), new Date(y, m, start + 7)];
  return [new Date(y, m, d), new Date(y, m, d + 1)];
}
