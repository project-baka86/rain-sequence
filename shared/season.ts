import { editions } from "./editions.ts";
import { rating, byRating, scoreKey, gradeTable, type Score } from "./model.ts";
import type { Row } from "./lab.ts";
const total = (a: Score[]) => a.reduce((n, s) => n + s.ra, 0);
export function season(
  scores: Score[],
  rows: Row[],
  index: number,
  estimate: boolean,
) {
  const charts = new Map(rows.map((r) => [scoreKey(r), r]));
  const eligible: Score[] = [];
  let missing = 0,
    unknown = 0,
    later = 0;
  const estimated = new Set<string>();
  for (const s of scores) {
    if (s.id >= 100000) continue;
    const key = scoreKey(s),
      c = charts.get(key)?.chart;
    const start = editions.indexOf(c?.jp || "");
    if (start < 0) {
      unknown++;
      continue;
    }
    if (start > index) {
      later++;
      continue;
    }
    const value = c?.editions?.[index];
    if (!value) {
      missing++;
      if (!estimate) continue;
      estimated.add(key);
    }
    const ds = value || s.ds;
    eligible.push({
      ...s,
      ds,
      isNew: start === index,
      ra: rating(ds, s.achievement),
    });
  }
  eligible.sort(byRating);
  const old = eligible.filter((s) => !s.isNew).slice(0, 35),
    fresh = eligible.filter((s) => s.isNew).slice(0, 15);
  const sum = total(old) + total(fresh);
  const merged = eligible.slice(0, 35);
  const gap = sum - total(merged);
  const gains = eligible
    .map((s) => {
      const group = s.isNew ? fresh : old,
        cap = s.isNew ? 15 : 35;
      const baseline = group.includes(s)
        ? s.ra
        : group.length < cap
          ? 0
          : group[cap - 1].ra;
      const next = gradeTable.findLast(
        ([lower]) => lower > s.achievement && rating(s.ds, lower) > baseline,
      );
      return { s, next, gain: next ? rating(s.ds, next[0]) - baseline : 0 };
    })
    .filter((x) => x.gain)
    .sort(
      (a, b) =>
        a.next![0] - a.s.achievement - (b.next![0] - b.s.achievement) ||
        b.gain - a.gain,
    );
  return {
    old,
    fresh,
    missing,
    unknown,
    later,
    estimated,
    sum,
    gap,
    gains,
    count: eligible.length,
    merged,
  };
}
export function roundLife(
  life: number,
  hits: number[],
  cost: number[],
  recovery: number,
  max: number,
  final: boolean,
) {
  const loss = hits.reduce((a, n, i) => a + cost[i] * n, 0);
  const remaining = Math.max(0, life - loss);
  return {
    loss,
    remaining,
    next: remaining && !final ? Math.min(max, remaining + recovery) : remaining,
  };
}
