import test from "node:test";
import assert from "node:assert/strict";
import {
  noteStats,
  draw,
  sheets,
  resolveRoute,
  period,
} from "../shared/lab.ts";
import { filterCommand } from "../shared/labRank.ts";
import { songs } from "../server/charts.ts";
import { sample } from "../server/demo.ts";
import { scoreKey } from "../shared/model.ts";
test("标准及 DX 物量、TAP 损失、满 DX 分", () => {
  assert.deepEqual(noteStats([1, 2, 3, 4]), noteStats([1, 2, 3, 0, 4]));
  assert.equal(noteStats([1, 2, 3, 1, 1])?.great, 1);
  assert.equal(noteStats([1, 2, 3, 1, 1])?.dx, 24);
  assert.equal(noteStats([0, 0, 0, 0]), undefined);
  assert.equal(noteStats([99, 0, 0, 0])?.ceiling, 100);
});
test("随机点歌同曲不同谱去重，目标刷新由实际成绩判断", () => {
  const pool = sheets(songs);
  assert.ok(pool.filter((x) => noteStats(x.chart.notes)).length > 5000);
  const rows = draw(pool, 4, () => 0.1);
  assert.equal(new Set(rows.map((x) => x.id)).size, 4);
  const p = sample(),
    s = p.scores[0];
  const goals = [{ key: scoreKey(s), target: 100, fresh: false }];
  assert.equal(
    resolveRoute({ ...p, scores: [{ ...s, achievement: 99 }] }, goals)[0].done,
    false,
  );
  assert.equal(
    resolveRoute({ ...p, scores: [{ ...s, achievement: 100 }] }, goals)[0].done,
    true,
  );
});
test("跨年周报从本地周一零点起，月报兼容闰日", () => {
  assert.deepEqual(period("周报", 2026, new Date(2026, 0, 1)), [
    new Date(2025, 11, 29),
    new Date(2026, 0, 5),
  ]);
  assert.deepEqual(period("月报", 2024, new Date(2024, 1, 29)), [
    new Date(2024, 1, 1),
    new Date(2024, 2, 1),
  ]);
  assert.deepEqual(filterCommand("紫14+b50"), {
    level: "14+",
    difficulty: "3",
    all: false,
  });
  assert.deepEqual(filterCommand("难度a50 13.5"), {
    level: "13.5",
    difficulty: "",
    all: true,
  });
});
