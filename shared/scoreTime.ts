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

// Validate the written day before Date.parse normalizes it or applies a zone offset.
function calendarTime(value: string) {
  if (/^\d{4}[-/]/.test(value)) {
    const parts = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?!\d)/.exec(value);
    if (!parts) return NaN;
    const year = Number(parts[1]),
      month = Number(parts[3]),
      day = Number(parts[4]);
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > new Date(Date.UTC(year, month, 0)).getUTCDate()
    )
      return NaN;
  }
  return Date.parse(value);
}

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
          : calendarTime(value);
    if (!Number.isFinite(ms) || ms <= 0) continue;
    const time = new Date(ms).toISOString();
    if (key === "time" && row.timeSource !== undefined) {
      const source = row.timeSource;
      return {
        time,
        timeSource:
          source === "last" || source === "play" || source === "upload"
            ? source
            : undefined,
      };
    }
    return { time, timeSource };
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

export function exportRows(rows: Score[], local = true) {
  return rows.map((s) => ({
    id: s.id,
    type: s.type,
    level_index: s.index,
    achievements: s.achievement,
    ...(local && s.time
      ? !s.timeSource
        ? { time: s.time, timeSource: "unknown" }
        : {
            [s.timeSource === "upload"
              ? "upload_time"
              : s.timeSource === "last"
                ? "last_played_time"
                : "play_time"]: s.time,
          }
      : {}),
    ...(local && s.playCount != null ? { play_count: s.playCount } : {}),
    dx_score: s.dx,
    fc: s.fc || null,
    fs: s.fs || null,
  }));
}
