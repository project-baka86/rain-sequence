import { scoreKey, rating, type Profile, type Score } from "./model.ts";
export type AxisData = Record<string, [number[], number, number[][]]>;
export function tendency(p: Profile, stats: AxisData) {
  const center = p.old.reduce((n, s) => n + s.ds, 0) / p.old.length;
  const g = (s: number) => Math.log(Math.max(0.001, 101 - s));
  const rows = p.scores.flatMap((s) => {
    const info = stats[scoreKey(s)];
    if (
      !info ||
      s.index < 3 ||
      s.ds < center - 1 ||
      s.ds > center + 1.5 ||
      !info[1] ||
      !p.old.length
    )
      return [];
    const [axes, votes, bands] = info;
    const b = bands.find((x) => x[0] <= p.rating && p.rating < x[1]);
    if (!b) return [];
    const z =
      (g(b[2] / 10000) - g(s.achievement)) /
      Math.max(0.05, (g(b[3] / 10000) - g(b[4] / 10000)) / 1.349);
    return [
      {
        s,
        median: b[2] / 10000,
        z: Math.max(-2, Math.min(2, z)),
        axes,
        w: votes / (votes + 5),
      },
    ];
  });
  const avg = (f: (x: (typeof rows)[number]) => number) =>
    rows.reduce((sum, x) => sum + f(x) * x.w, 0) /
    (rows.reduce((sum, x) => sum + x.w, 0) || 1);
  const z = avg((x) => x.z);
  const axes = ["爆发", "键盘", "星星", "节奏", "体力", "读谱"].map(
    (label, i) => {
      const m = avg((x) => x.axes[i]);
      const value =
        avg((x) => (x.axes[i] - m) * (x.z - z)) /
        Math.sqrt(0.01 + avg((x) => (x.axes[i] - m) ** 2));
      return { label, score: Math.round(50 + 45 * Math.tanh(value)) };
    },
  );
  return { axes, n: rows.length, rows };
}
export function axisEvidence(
  rows: ReturnType<typeof tendency>["rows"],
  axis: number,
) {
  const pool = rows
    .filter((r) => r.axes[axis] >= 1)
    .map((r) => ({
      ...r,
      gap: Math.round((r.median - r.s.achievement) * 10000) / 10000,
    }))
    .sort((a, b) => a.gap - b.gap);
  const below = pool.filter((r) => r.gap > 0);
  const n = pool.length;
  const median = n
    ? (pool[Math.floor((n - 1) / 2)].gap + pool[Math.floor(n / 2)].gap) / 2
    : null;
  return { n, median, below, targets: below.slice(0, 3) };
}
export type Plan = { s: Score; target: number; fresh: boolean };
export function simulate(p: Profile, plans: Plan[]) {
  let sum = 0;
  for (const fresh of [false, true]) {
    const entries = new Map(
      (fresh ? p.fresh : p.old).map((s) => [scoreKey(s), s.ra]),
    );
    for (const { s, target, fresh: f } of plans)
      if (f === fresh)
        entries.set(scoreKey(s), Math.max(s.ra, rating(s.ds, target)));
    sum += [...entries.values()]
      .sort((a, b) => b - a)
      .slice(0, fresh ? 15 : 35)
      .reduce((n, x) => n + x, 0);
  }
  return sum;
}
