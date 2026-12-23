import {
  rating,
  scoreKey,
  type Profile,
  type Score,
  type Song,
} from "./model.ts";
export function suggestions(p: Profile, catalog: Song[]) {
  const songs = new Map(catalog.map((s) => [s.id, s]));
  return p.scores
    .flatMap((s) => {
      if (s.id >= 100000 || s.achievement >= 100.5) return [];
      const fresh =
        p.source === "adx"
          ? songs
              .get(s.id)
              ?.difficulties[s.type].find((c) => c.difficulty === s.index)
              ?.jp === "MAGiCAL"
          : s.isNew;
      const group = fresh ? p.fresh : p.old;
      const floor =
        group.find((r) => scoreKey(r) === scoreKey(s))?.ra ??
        (group.length < (fresh ? 15 : 35)
          ? 0
          : Math.min(...group.map((r) => r.ra)));
      for (const target of [97, 98, 99, 99.5, 100, 100.5]) {
        const gain = rating(s.ds, target) - floor;
        if (target > s.achievement && gain > 0)
          return [{ s, target, gain, fresh, gap: target - s.achievement }];
      }
      return [];
    })
    .sort((a, b) => a.gap - b.gap || b.gain - a.gain);
}
export function fitRows(
  scores: Score[],
  values: Record<string, (number | null)[]>,
) {
  return scores
    .flatMap((s) => {
      const fit = values[s.id + (s.type === "dx" ? 10000 : 0)]?.[s.index];
      return fit && s.ds > 0
        ? [{ s, fit, gold: +(fit - s.ds).toFixed(3) }]
        : [];
    })
    .sort((a, b) => b.gold - a.gold);
}
export function strength(scores: Score[]) {
  const buckets = new Map<number, number[]>();
  for (const s of scores) {
    if (s.id >= 100000 || s.index < 3 || !s.ds) continue;
    const floor = Math.floor(s.ds * 2) / 2;
    if (!buckets.has(floor)) buckets.set(floor, []);
    buckets.get(floor)!.push(s.achievement);
  }
  return [...buckets]
    .sort(([a], [b]) => b - a)
    .map(([ds, values]) => {
      values.sort((a, b) => a - b);
      const n = values.length;
      return {
        ds,
        n,
        median:
          (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2,
        sss: values.filter((x) => x >= 100).length / n,
      };
    });
}
