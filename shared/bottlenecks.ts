import { gradeTable, scoreKey, type Score } from "./model.ts";

export type Observation = { at: string; items: Score[] };

export function closeCalls(scores: Score[]) {
  return scores
    .flatMap((s) => {
      if (s.id >= 100000) return [];
      const next = gradeTable.findLast(([min]) => min > s.achievement);
      if (!next) return [];
      const gap = Math.round((next[0] - s.achievement) * 10000) / 10000;
      return gap > 0 && gap <= 0.2 ? [{ s, grade: next[1], gap }] : [];
    })
    .sort((a, b) => a.gap - b.gap || b.s.ds - a.s.ds);
}

export function bottlenecks(scores: Score[], batches: Observation[]) {
  const archive = new Map(
    scores
      .filter((s) => s.id < 100000 && s.achievement < 101)
      .map((s) => [scoreKey(s), s]),
  );
  const logs = new Map<string, Score[]>();
  for (const b of [...batches].sort((a, b) => a.at.localeCompare(b.at))) {
    const seen = new Set<string>();
    for (const row of b.items) {
      const key = scoreKey(row);
      if (seen.has(key) || !archive.has(key)) continue;
      seen.add(key);
      const list = logs.get(key) ?? [];
      list.push(row);
      logs.set(key, list);
    }
  }
  let repeated = 0;
  const stalls = [];
  for (const [key, rows] of logs) {
    const s = archive.get(key)!;
    // Only consider observations since the first appearance of the current best.
    const first = rows.findIndex((x) => x.achievement === s.achievement);
    if (first < 0) continue;
    let maxCount: number | undefined,
      firstTime: number | undefined,
      lastTime: number | undefined;
    let changes = 0;
    for (const [index, row] of rows.slice(first).entries()) {
      const stamp =
        row.time && (row.timeSource === "play" || row.timeSource === "last")
          ? Date.parse(row.time)
          : NaN;
      const timed = Number.isFinite(stamp);
      const count = row.playCount;
      const later = timed && lastTime !== undefined && stamp > lastTime;
      const played =
        count !== undefined && maxCount !== undefined && count > maxCount;
      if (later || played) changes++;
      else if (index > 0 && row.achievement === s.achievement) repeated++;
      if (timed) {
        firstTime ??= stamp;
        lastTime = Math.max(lastTime ?? stamp, stamp);
      }
      if (count !== undefined) maxCount = Math.max(maxCount ?? 0, count);
    }
    const days = Math.floor(((lastTime ?? 0) - (firstTime ?? 0)) / 86400000);
    if (changes >= 2 && days >= 7) stalls.push({ s, changes, days });
  }
  return {
    repeated,
    stalls: stalls.sort((a, b) => b.days - a.days || b.changes - a.changes),
  };
}
