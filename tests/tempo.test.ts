import test from "node:test";
import assert from "node:assert/strict";
import { tempoLine } from "../shared/tempo.ts";
test("变速曲线按媒体时间绘制阶梯，合并同刻 BPM 并忽略末尾", () => {
  const line = tempoLine(10, 120, [
    { time: 0, bpm: 120 },
    { time: 2, bpm: 130 },
    { time: 2, bpm: 180 },
    { time: 3, bpm: 180 },
    { time: 7, bpm: 120 },
    { time: 10, bpm: 200 },
  ]);
  assert.deepEqual(line, {
    path: "M0 40H200.00V6H700.00V40H1000",
    min: 120,
    max: 180,
  });
  assert.equal(
    tempoLine(9, 110, [
      { time: 0, bpm: 100 },
      { time: 3, bpm: 100 },
    ]).path,
    "",
  );
});
