import {
  grade,
  gradeTable,
  rating,
  scoreKey,
  type Profile,
  type Score,
  type Song,
} from "./model.ts";
import { simulate, type Plan } from "./planner.ts";
import type { TrainingItem } from "./coach.ts";

type Option = Plan & { ra: number; cost: number; key: string };

// A replacement competes with both the chart's existing RA and the current
// cutoff. Rebuild those cutoffs after every choice, separately for B35/B15.
function cutoffs(p: Profile, plans: Plan[]) {
  return [false, true].map((fresh) => {
    const slots = fresh ? 15 : 35;
    const map = new Map(
      (fresh ? p.fresh : p.old).map((s) => [scoreKey(s), s.ra]),
    );
    for (const step of plans)
      if (step.fresh === fresh)
        map.set(scoreKey(step.s), rating(step.s.ds, step.target));
    return [...map.values()].sort((a, b) => b - a)[slots - 1] ?? 0;
  });
}

export function targetPlan(
  p: Profile,
  catalog: Song[],
  goal: number,
  playable?: (s: Score) => boolean,
): { items: TrainingItem[]; total: number } {
  const base = simulate(p, []);
  if (!Number.isFinite(goal) || goal <= base) return { items: [], total: base };
  const songs = new Map(catalog.map((s) => [s.id, s]));
  const ranked = new Map([
    ...p.old.map((s) => [scoreKey(s), false] as const),
    ...p.fresh.map((s) => [scoreKey(s), true] as const),
  ]);
  const best = new Map<string, Score>();
  for (const s of p.scores) {
    const key = scoreKey(s);
    if (!best.has(key) || s.achievement > best.get(key)!.achievement)
      best.set(key, s);
  }
  const pool: Option[] = [];
  for (const [key, score] of best) {
    if (
      score.id >= 100000 ||
      !(score.ds > 0) ||
      !(score.achievement >= 0 && score.achievement < 100.5) ||
      !songs
        .get(score.id)
        ?.difficulties[score.type].some((c) => c.difficulty === score.index)
    )
      continue;
    const fresh = ranked.get(key) ?? score.isNew;
    const s = fresh === score.isNew ? score : { ...score, isNew: fresh };
    const ceiling = Math.min(
      100.5,
      s.achievement + (s.achievement < 97 ? 3 : 1.5),
    );
    const milestones: number[] = gradeTable
      .map(([threshold]) => threshold)
      .filter((t) => t > s.achievement && t <= ceiling);
    // Lower grades may be ten points apart. Offer a reachable partial step.
    if (!milestones.length) milestones.push(+ceiling.toFixed(4));
    const preview = playable?.(s);
    for (const target of milestones) {
      const ra = rating(s.ds, target);
      if (ra <= s.ra || target <= s.achievement) continue;
      const cost = (0.08 + target - s.achievement) * (preview ? 0.95 : 1);
      pool.push({ s, target, fresh, ra, cost, key });
    }
  }
  pool.sort((a, b) => a.cost - b.cost || a.key.localeCompare(b.key));
  function choose(maxGain: boolean) {
    const plans: Plan[] = [],
      items: TrainingItem[] = [];
    let total = base;
    while (total < goal && items.length < 6) {
      const floor = cutoffs(p, plans);
      let selected: Option | undefined,
        priority = 0;
      for (const option of pool) {
        if (plans.some((t) => t.s.id === option.s.id)) continue;
        const delta =
          option.ra - Math.max(option.s.ra, floor[Number(option.fresh)]);
        if (delta <= 0) continue;
        const value = maxGain
          ? delta
          : Math.min(delta, goal - total) / option.cost;
        if (value > priority) {
          priority = value;
          selected = option;
        }
      }
      if (!selected) break;
      const { s, fresh, target } = selected;
      const plan = { s, target, fresh };
      const next = simulate(p, [...plans, plan]);
      if (next <= total) break;
      const label = grade(target);
      const gain = simulate(p, [plan]) - base;
      items.push({
        s,
        target,
        gain,
        stage: items.length < 2 ? 0 : items.length < 4 ? 1 : 2,
        reason:
          label +
          " · 提升 " +
          (target - s.achievement).toFixed(4) +
          " 个百分点，组合再增 " +
          (next - total) +
          " RA",
      });
      plans.push(plan);
      total = next;
    }
    return { items, total };
  }
  const efficient = choose(false);
  if (efficient.total >= goal) return efficient;
  // Tiny gaps can use all six slots before the target is reached. Try a
  // higher-yield route as a fallback, without promising an optimal solution.
  const stretch = choose(true);
  return stretch.total > efficient.total ? stretch : efficient;
}
