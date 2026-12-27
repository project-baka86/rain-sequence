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
