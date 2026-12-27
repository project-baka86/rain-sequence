import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../server/demo.ts";
import { recap } from "../shared/recap.ts";
import { scoreKey } from "../shared/model.ts";
test("复盘区分本人勾选、提高未达标、达标与成绩缺失", () => {
  const list = sample()
    .scores.slice(0, 4)
    .map((s) => ({
      s: { ...s, achievement: 99.3 },
      stage: 0 as const,
      reason: "",
      target: 100,
      gain: 0,
    }));
  const results = recap(
    list,
    list
      .slice(0, 3)
      .map(({ s }, i) => ({ ...s, achievement: [99.3, 99.9, 100.01][i] })),
    [scoreKey(list[0].s)],
  );
  assert.deepEqual(
    results.map((r) => r.practiced),
    [true, true, true, false],
  );
  assert.deepEqual(
    results.map((r) => r.reached),
    [false, false, true, false],
  );
  assert.deepEqual(
    results.map((r) => r.delta),
    [0, 0.6, 0.71, null],
  );
  assert.deepEqual(
    results.map((r) => r.remaining),
    [0.7, 0.1, 0, null],
  );
});
