import { scoreKey, type Score } from "./model.ts";
import type { TrainingItem } from "./coach.ts";

export function recap(
  items: TrainingItem[],
  scores: Score[],
  checked: string[],
) {
  const live = new Map(scores.map((s) => [scoreKey(s), s.achievement]));
  return items.map(({ s, target }) => {
    const key = scoreKey(s),
      now = live.get(key);
    const delta =
      now === undefined
        ? null
        : Math.round((now - s.achievement) * 10000) / 10000;
    const reached = now !== undefined && now >= target;
    return {
      key,
      title: s.title,
      delta,
      reached,
      practiced:
        checked.includes(key) || reached || (delta !== null && delta > 0),
      remaining:
        now === undefined
          ? null
          : Math.max(0, Math.round((target - now) * 10000) / 10000),
    };
  });
}
export type Recap = {
  at: string;
  startedOn?: string;
  tag: string;
  change: number;
  rows: ReturnType<typeof recap>;
};
