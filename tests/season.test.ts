import test from "node:test";
import assert from "node:assert/strict";
import { season, roundLife } from "../shared/season.ts";
import { sample } from "../server/demo.ts";
import { songs, parseScores, readScore } from "../server/charts.ts";
import { exportRows } from "../server/services.ts";
import { sheets } from "../shared/lab.ts";
import { editions } from "../shared/editions.ts";
test("换代试算只纳入已发行谱面，严格模式排除缺失定数", () => {
  const p = sample(),
    rows = sheets(songs),
    version = editions.indexOf("PRiSM PLUS");
  const d = season(p.scores, rows, version, true),
    strict = season(p.scores, rows, version, false);
  assert.equal(d.count - strict.count, d.missing);
  assert.ok(d.count > 35 && d.missing > 0);
  assert.equal(d.old.length, 35);
  assert.equal(
    d.sum - d.gap,
    d.merged.reduce((n, s) => n + s.ra, 0),
  );
  assert.ok(d.gains.every((x) => x.gain > 0 && x.next![0] > x.s.achievement));
  assert.equal(strict.estimated.size, 0);
});
test("段位失败不回复，过关回复封顶，末曲无回复", () => {
  assert.equal(roundLife(10, [0, 0, 2], [1, 3, 5], 10, 100, false).next, 0);
  assert.equal(roundLife(100, [1, 2, 0], [1, 3, 5], 10, 100, false).next, 100);
  assert.equal(roundLife(100, [1, 2, 0], [1, 3, 5], 10, 100, true).next, 93);
});
test("同谱重复计数与无游玩时间的导入导出", () => {
  const row = {
    id: 1516,
    type: "dx",
    level_index: 3,
    achievements: 100.5,
    upload_time: "2025-01-01T00:00:00Z",
  };
  const { preview, scores } = parseScores([
    row,
    { ...row, achievements: 99 },
    {},
  ]);
  assert.equal(preview.duplicates, 1);
  assert.equal(preview.skipped, 1);
  assert.equal(scores[0].achievement, 100.5);
  assert.equal(readScore(exportRows(scores)[0]).timeSource, "upload");
  assert.equal(
    readScore({ ...row, last_played_time: row.upload_time }).timeSource,
    "last",
  );
  assert.equal(
    readScore({ ...row, play_time: row.upload_time }).timeSource,
    "play",
  );
});
