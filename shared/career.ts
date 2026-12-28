import { scoreKey, type Profile, type Score, type Point } from "./model.ts";

const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (date: Date) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
export function calendarDays(month: string) {
  const first = new Date(month + "-01T12:00:00");
  const length = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0,
  ).getDate();
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: Math.ceil((length + offset) / 7) * 7 }, (_, i) =>
    i < offset || i >= length + offset ? "" : month + "-" + pad(i - offset + 1),
  );
}
export type Milestone = {
  date: string;
  label: string;
  score?: Score;
  total?: number;
};
type Timed = Score & { timeSource?: string };
const pointTime = (d: string) =>
  Date.parse(/^\d{4}-\d\d-\d\d$/.test(d) ? d + "T00:00:00" : d);
export function attendance(
  p: Pick<Profile, "scores" | "recent">,
  extra: Score[] = [],
  now = new Date(),
) {
  const plays = new Map<string, Timed>();
  let skipped = 0;
  // Explicit play observations take priority over bests, which may carry a merged FC marker.
  for (const row of [...p.scores, ...extra, ...p.recent] as Timed[]) {
    const stamp = Date.parse(row.time || "");
    if (
      !Number.isFinite(stamp) ||
      stamp > +now ||
      row.timeSource === "upload"
    ) {
      skipped++;
      continue;
    }
    const key = scoreKey(row) + "@" + stamp;
    if (row.timeSource !== "last" || !plays.has(key)) plays.set(key, row);
  }
  const ordered = [...plays.values()].sort(
    (a, b) => Date.parse(a.time!) - Date.parse(b.time!),
  );
  return { ordered, skipped };
}

export function career(
  p: Pick<Profile, "scores" | "recent" | "trend">,
  extra: Score[] = [],
  now = new Date(),
) {
  const { ordered, skipped } = attendance(p, extra, now);
  const days = new Map<string, Score[]>(),
    milestones: Milestone[] = [];
  const first = new Set<string>();
  let streak = 0,
    longest = 0,
    lastDay = 0;
  for (const s of ordered) {
    const date = localDay(new Date(s.time!));
    if (!days.has(date)) {
      const index = Date.parse(date) / 86400000;
      streak = index === lastDay + 1 ? streak + 1 : 1;
      longest = Math.max(longest, streak);
      lastDay = index;
      days.set(date, []);
    }
    days.get(date)!.push(s);
    if (s.timeSource === "last") continue;
    function record(label: string) {
      if (first.has(label)) return;
      first.add(label);
      milestones.push({ date, label, score: s });
    }
    record("第一条游玩记录");
    if (s.fc) record("首次 FC 以上");
    if (s.fc.startsWith("ap")) record("首次 AP 以上");
    if (s.fc === "app") record("首次 AP+");
    if (s.achievement >= 100) record("首次 SSS 以上");
    if (s.achievement >= 100.5) record("首次 SSS+");
    if (
      s.achievement >= 100 &&
      ["13", "13+", "14", "14+", "15"].includes(s.level)
    )
      record(s.level + " 首次 SSS 以上");
  }
  const points = new Map<string, Point>();
  for (const t of p.trend) {
    const time = pointTime(t.date);
    if (
      !Number.isFinite(time) ||
      time > +now ||
      !Number.isFinite(t.total) ||
      t.total < 0
    )
      continue;
    const date = localDay(new Date(time));
    if (!points.has(date) || pointTime(points.get(date)!.date) <= time)
      points.set(date, t);
  }
  const trend = [...points]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, t]) => ({ date, total: t.total }));
  let peak = trend[0]?.total ?? 0;
  for (const point of trend) {
    if (point.total > peak) {
      const mark = Math.floor(point.total / 500) * 500;
      if (mark > peak)
        milestones.push({
          label: "Rating 突破 " + mark.toLocaleString(),
          date: point.date,
          total: point.total,
        });
      peak = point.total;
    }
  }
  milestones.sort((a, b) => b.date.localeCompare(a.date));
  return { days, ordered, streak: longest, milestones, trend, skipped, peak };
}
