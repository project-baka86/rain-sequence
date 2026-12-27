import { test } from "node:test";
import assert from "node:assert/strict";
import { sample } from "../server/demo.ts";
import { songs } from "../server/charts.ts";
import { dailyPlan } from "../shared/coach.ts";
import { simulate } from "../shared/planner.ts";
import { scoreKey } from "../shared/model.ts";
test("每日训练分组稳定、曲目不同、单曲收益与组合重新排榜", () => {
  const p = sample();
  const goal = p.old[0];
  const scores = [
    ...p.scores.filter((s) => s.id !== goal.id),
    { ...goal, achievement: 99 },
  ];
  const input = { ...p, scores };
  const data = {
    [scoreKey(goal)]: [
      [0, 0, 0, 0, 0, 1.5],
      8,
      [[0, 99999, 993000, 990000, 1000000]],
    ] as [number[], number, number[][]],
  };
  const plan = dailyPlan(
    input,
    songs,
    data,
    5,
    "2026-10-10",
    (s) => s.id === goal.id,
  );
  assert.deepEqual(
    plan.items.map((x) => x.stage),
    [0, 0, 1, 1, 2, 2],
  );
  assert.equal(new Set(plan.items.map((x) => x.s.id)).size, 6);
  assert.deepEqual(
    plan.items.map((x) => x.s.id),
    dailyPlan(
      { ...input, scores: scores.slice().reverse() },
      songs,
      data,
      5,
      "2026-10-10",
      (s) => s.id === goal.id,
    ).items.map((x) => x.s.id),
  );
  const focus = plan.items.find((x) => x.s.id === goal.id);
  assert.equal(focus?.stage, 1);
  assert.equal(focus.target, 99.3);
  assert.match(focus.reason, /读谱/);
  for (const { s, target, gain } of plan.items) {
    assert.ok(target > s.achievement && target <= 101);
    assert.equal(
      gain,
      simulate(input, [{ s, target, fresh: s.isNew }]) - simulate(input, []),
    );
  }
  assert.equal(
    plan.total,
    simulate(
      input,
      plan.items.map(({ s, target }) => ({ s, target, fresh: s.isNew })),
    ),
  );
});
test("无成绩、满分、缺失曲目或同曲重复谱面不会生成虚构任务", () => {
  const p = sample();
  const seed = p.old[0];
  const full = { ...seed, achievement: 101 };
  const score = { ...seed, achievement: 100.63 };
  assert.equal(
    dailyPlan({ ...p, scores: [full] }, songs, {}, -1, "").items.length,
    0,
  );
  assert.equal(dailyPlan(p, [], {}, -1, "").items.length, 0);
  assert.equal(
    dailyPlan({ ...p, scores: [score, score] }, songs, {}, -1, "").items.length,
    1,
  );
  assert.deepEqual(
    dailyPlan({ ...p, scores: [], old: [], fresh: [] }, songs, {}, -1, ""),
    { items: [], total: 0 },
  );
});
