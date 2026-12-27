import assert from "node:assert/strict";
import test from "node:test";
import { readAnalysis } from "../src/raincore.ts";

test("无效的 RainCore 总物量触发重试", () => {
  for (const totalNotes of [undefined, {}, "10", 0, -1, 1.5, Infinity])
    assert.equal(readAnalysis({ totalNotes }), null);
});

test("部分损坏的分析仍保留有效技巧、零值和难点", () => {
  const report = readAnalysis({
    totalNotes: 120,
    tapCount: 0,
    holdCount: {},
    minBpm: 132.5,
    radarAxes: [
      null,
      { label: "交互", score: 0 },
      { label: "速度", score: "9" },
    ],
    patterns: [
      { measure: 0, label: "纵连", beat: 0 },
      { measure: -1, label: "无效" },
    ],
    difficultyTag: {
      estimatedLevel: 14.2,
      actualLevel: 14,
      deviation: 0.2,
      topFeatures: {},
    },
  });
  assert.ok(report);
  assert.equal(report.tapCount, 0);
  assert.equal(report.holdCount, undefined);
  assert.equal(report.minBpm, 132.5);
  assert.deepEqual(report.radarAxes, [{ label: "交互", score: 0 }]);
  assert.equal(report.patterns.length, 1);
  assert.equal(report.patterns[0].beat, 0);
  assert.equal(report.difficultyTag?.deviation, 0.2);
  assert.deepEqual(report.difficultyTag?.topFeatures, []);
});
