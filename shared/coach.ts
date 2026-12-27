import {
  gradeTable,
  scoreKey,
  type Profile,
  type Song,
  type Score,
} from "./model.ts";
import { simulate, tendency, type AxisData } from "./planner.ts";

export type TrainingItem = {
  s: Score;
  target: number;
  gain: number;
  reason: string;
  stage: 0 | 1 | 2;
};

// Seeded tie-breaker makes a day's selection independent of input order.
function variation(key: string) {
  let hash = 0;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash >>> 0) / 4294967296;
}

export function dailyPlan(
  p: Profile,
  catalog: Song[],
  data: AxisData,
  axis: number,
  seed: string,
  playable?: (s: Score) => boolean,
  hasCover?: (s: Score) => boolean,
) {
  const base = simulate(p, []);
  const analysis = tendency(p, data);
  const direction = analysis.axes[axis]
    ? axis
    : analysis.n >= 35
      ? analysis.axes.reduce(
          (i, x, k) => (x.score < analysis.axes[i].score ? k : i),
          0,
        )
      : 0;
  const label = analysis.axes[direction].label;
  const charts = new Map(catalog.map((song) => [song.id, song]));
  const ranked = new Map([
    ...p.old.map((s) => [scoreKey(s), false] as const),
    ...p.fresh.map((s) => [scoreKey(s), true] as const),
  ]);
  const scores = p.scores.filter(
    (s) =>
      s.id < 100000 &&
      s.ds > 0 &&
      s.achievement >= 0 &&
      s.achievement < 101 &&
      charts
        .get(s.id)
        ?.difficulties[s.type].some((c) => c.difficulty === s.index),
  );
  const reference = p.old.length ? p.old : scores;
  const center =
    reference.reduce((sum, s) => sum + s.ds, 0) / (reference.length || 1);
  const pool = scores.map((score) => {
    const key = scoreKey(score);
    const fresh = ranked.get(key) ?? score.isNew;
    const s = fresh === score.isNew ? score : { ...score, isNew: fresh };
    const stat = data[key];
    const weight = stat?.[1] ? stat[0][direction] || 0 : 0;
    const band = stat?.[2].find(([lo, hi]) => lo <= p.rating && p.rating < hi);
    const median = band ? band[2] / 10000 : 0;
    const deficit = median - s.achievement;
    // Allow a small personal-best target even above the rating cap.
    const next =
      gradeTable.findLast(([threshold]) => threshold > s.achievement)?.[0] ??
      101;
    const target = Math.min(
      next,
      Math.round(
        (s.achievement +
          (s.achievement < 97 ? 2 : s.achievement >= 100.5 ? 0.05 : 1)) *
          10000,
      ) / 10000,
    );
    const gain = simulate(p, [{ s, target, fresh }]) - base;
    const bonus =
      (playable?.(s) ? 1.8 : 0) +
      (p.source === "demo" && hasCover?.(s) ? 3 : 0);
    return { key, s, target, gain, deficit, median, weight, bonus };
  });
  const selected = new Set<number>();
  const items: TrainingItem[] = [];
  // Reserve scoring opportunities first, before an easy warmup can take them.
  for (const stage of [2, 1, 0] as const) {
    const priority = (x: (typeof pool)[number]) => {
      const { s, weight, deficit, gain, target, key, bonus } = x;
      const delta = target - s.achievement;
      const jitter = variation(seed + "|" + stage + "|" + key) * 1.6;
      const fit =
        stage === 2
          ? (gain > 0 ? 20 : 0) +
            Math.log2(1 + gain) -
            2 * delta -
            Math.abs(s.ds - center - 0.3)
          : stage === 1
            ? (weight >= 1 ? 8 : 0) +
              (deficit > 0 && weight >= 1 ? 4 : 0) +
              Math.min(3, weight * 2) -
              Math.abs(s.ds - center) -
              Math.min(4, Math.abs(x.median ? deficit : 0))
            : -2 * Math.abs(s.ds - (center - 0.85)) -
              Math.min(5, Math.abs(99.8 - s.achievement)) -
              (s.ds >= center ? 3 : 0);
      return fit + bonus + jitter;
    };
    const ordered = pool
      .filter((x) => !selected.has(x.s.id))
      .map((x) => ({ x, rank: priority(x) }))
      .sort((a, b) => b.rank - a.rank || a.x.key.localeCompare(b.x.key));
    let count = 0;
    for (const { x } of ordered) {
      const { s, weight, median, deficit } = x;
      if (selected.has(s.id)) continue;
      const target =
        stage === 1 && deficit > 0 && weight >= 1
          ? Math.min(median, x.target)
          : x.target;
      const gain = simulate(p, [{ s, target, fresh: s.isNew }]) - base;
      const reason =
        stage === 0
          ? "定数 " + s.ds.toFixed(1) + " · 熟悉节奏，先稳定判定"
          : stage === 1 && weight >= 1
            ? label +
              "轴 " +
              weight.toFixed(2) +
              (median
                ? " · 同段中位 " + median.toFixed(4) + "%"
                : " · 练习配置衔接")
            : stage === 1
              ? "专项样本不足 · 同难度巩固"
              : gain > 0
                ? "单曲达标预计 +" + gain + " RA"
                : "突破个人最佳 · 暂无 Rating 增益";
      items.push({ s, target, gain, reason, stage });
      selected.add(s.id);
      if (++count === 2) break;
    }
  }
  items.sort((a, b) => a.stage - b.stage);
  const total = simulate(
    p,
    items.map(({ s, target }) => ({ s, target, fresh: s.isNew })),
  );
  return { items, total };
}
