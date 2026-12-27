import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../server/demo.ts";
import { bottlenecks, closeCalls } from "../shared/bottlenecks.ts";
import type { Score } from "../shared/model.ts";
const score = { ...sample().scores[0], achievement: 99.94, playCount: 7 };
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();
const row = (day: number, source: Score["timeSource"] = "play") => ({
  ...score,
  time: at(day),
  timeSource: source,
});
const history = (...rows: Score[]) =>
  bottlenecks(
    [score],
    rows.map((item, i) => ({ at: at(i + 1), items: [item] })).reverse(),
  );
test("上传不等于游玩，重复批次和旧时间不能判为瓶颈", () => {
  assert.deepEqual(history(row(1), row(1), row(1)), {
    repeated: 2,
    stalls: [],
  });
  assert.equal(
    history(row(1, "upload"), row(4, "upload"), row(15, "upload")).stalls
      .length,
    0,
  );
  assert.equal(history(row(1), row(8), row(3)).stalls.length, 0);
  assert.equal(history(row(1), row(4), row(7)).stalls.length, 0);
});
test("只分析首次观察到当前最佳后的新增游玩，按真实游玩跨度判断", () => {
  assert.equal(
    history({ ...row(1), achievement: 99 }, row(4), row(12)).stalls.length,
    0,
  );
  assert.deepEqual(history(row(1), row(6, "last"), row(8)).stalls, [
    { s: score, changes: 2, days: 7 },
  ]);
  assert.equal(
    history(row(1), { ...row(1), playCount: 8 }, row(9)).stalls.length,
    1,
  );
});
test("评级门槛包含 0.2 边界，排除 SSS+、宴谱及已达标记录", () => {
  const list = closeCalls([
    score,
    { ...score, id: 100001 },
    { ...score, achievement: 99.8 },
    { ...score, achievement: 100.5 },
    { ...score, achievement: 100 },
  ]);
  assert.deepEqual(
    list.map((x) => [x.grade, x.gap]),
    [
      ["SSS", 0.06],
      ["SSS", 0.2],
    ],
  );
});
