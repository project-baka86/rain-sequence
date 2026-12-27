import type { Score } from "./model.ts";
type Stamp = Pick<Score, "time" | "timeSource">;
export const stampLabels = {
  play: "游玩",
  last: "最后游玩",
  upload: "上传",
  unknown: "未标明",
  missing: "无时间",
};
export function stampKind(s: Stamp) {
  return s.time && Number.isFinite(Date.parse(s.time))
    ? (s.timeSource ?? "unknown")
    : "missing";
}
export function matchesStamp(s: Stamp, kind: string, from: string, to: string) {
  if (!kind && !from && !to) return true;
  const actual = stampKind(s);
  if (kind && actual !== kind) return false;
  if (!from && !to) return true;
  if (actual === "missing") return false;
  const date = new Date(s.time!);
  const local = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  return (!from || local >= from) && (!to || local <= to);
}

const sources = [
  ["play_time", "play"],
  ["time", "play"],
  ["last_played_time", "last"],
  ["upload_time", "upload"],
] as const;

export function readStamp(row: Record<string, unknown>): Stamp {
  for (const [key, timeSource] of sources) {
    const raw = row[key];
    if (typeof raw !== "string" && typeof raw !== "number") continue;
    const value = String(raw).trim();
    if (!value) continue;
    // Date.parse accepts "0" as a calendar date. Only interpret unambiguous Unix units.
    const ms = /^\d{10}$/.test(value)
      ? Number(value) * 1000
      : /^\d{13}$/.test(value)
        ? Number(value)
        : /^[+-]?[\d.]+$/.test(value)
          ? NaN
          : Date.parse(value);
    if (Number.isFinite(ms) && ms > 0)
      return { time: new Date(ms).toISOString(), timeSource };
  }
  return {};
}

export function preferredStamp(a: Stamp, b: Stamp): Stamp {
  const priority = { play: 4, last: 3, upload: 2, unknown: 1, missing: 0 };
  const delta = priority[stampKind(a)] - priority[stampKind(b)];
  const pick =
    delta > 0 || (delta === 0 && Date.parse(a.time!) > Date.parse(b.time!))
      ? a
      : b;
  return { time: pick.time, timeSource: pick.timeSource };
}
