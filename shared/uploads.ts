import { stampKind, stampLabels } from "./scoreTime.ts";
import { scoreKey, type Score, type Source } from "./model.ts";
export function batch(
  source: Source,
  rows: Score[],
  before?: Score[],
  at = new Date().toISOString(),
  delta: number | null = null,
) {
  const previous = new Map(before?.map((s) => [scoreKey(s), s.achievement]));
  const items = rows.map((s) => ({
    ...s,
    previous: previous.get(scoreKey(s)),
  }));
  return {
    source,
    delta,
    at,
    count: items.length,
    added: before ? items.filter((s) => s.previous === undefined).length : null,
    improved: before
      ? items.filter(
          (s) => s.previous !== undefined && s.achievement > s.previous,
        ).length
      : null,
    items,
  };
}
export type Batch = ReturnType<typeof batch>;
export type Summary = Omit<Batch, "items"> & { id: number };
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString("zh-CN", { hour12: false });

export function scoreTimestamp(row: Pick<Score, "time" | "timeSource">) {
  const kind = stampKind(row);
  if (kind === "missing") return "未提供时间";
  const label =
    kind === "unknown" ? "时间来源未标明" : stampLabels[kind] + "时间";
  return label + " " + stamp(row.time!);
}
