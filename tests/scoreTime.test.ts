import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesStamp, stampKind } from "../shared/scoreTime.ts";
test("本地日期含首尾整天，上传不计入游玩", () => {
  const a = "2026-03-08",
    b = "2026-03-10";
  for (const time of [
    new Date(2026, 2, 8),
    new Date(2026, 2, 10, 23, 59, 59, 999),
  ]) {
    const s = { time: time.toISOString(), timeSource: "upload" as const };
    assert(matchesStamp(s, "upload", a, b));
    assert(!matchesStamp(s, "play", a, b));
    assert(!matchesStamp(s, "", b, a));
  }
  assert(
    !matchesStamp({ time: new Date(2026, 2, 11).toISOString() }, "", a, b),
  );
  assert(!matchesStamp({}, "", a, ""));
  assert(matchesStamp({ time: "invalid" }, "missing", "", ""));
  assert.equal(stampKind({ time: "2026-03-09" }), "unknown");
});
import { parseScores, readScore } from "../server/charts.ts";
const base = { id: 1516, type: "dx", level_index: 3, achievements: 100 };
const date = "2025-01-02T00:00:00.000Z";
test("时间字段逐项校验，跳过空值、错误日期和零占位", () => {
  const row = readScore({
    ...base,
    play_time: " ",
    time: "0",
    last_played_time: "oops",
    upload_time: date,
  });
  assert.equal(row.time, date);
  assert.equal(row.timeSource, "upload");
  assert.equal(readScore({ ...base, time: 0 }).time, undefined);
  for (const time of [Date.parse(date), String(Date.parse(date) / 1000)])
    assert.equal(readScore({ ...base, time }).time, date);
});
test("同分合并优先保留游玩时间，低分日期不能套给高分", () => {
  const later = "2025-02-03T00:00:00.000Z";
  const rows = [
    { ...base, play_time: date },
    { ...base, upload_time: later },
    base,
    { ...base, achievements: 99, time: later },
  ];
  for (const input of [rows, [...rows].reverse()]) {
    const { scores, preview } = parseScores(input);
    assert.equal(scores[0].time, date);
    assert.equal(scores[0].timeSource, "play");
    assert.equal(preview.timeCounts?.play, 1);
    assert.equal(preview.duplicates, 3);
  }
  assert.equal(
    parseScores([base, { ...base, achievements: 99, time: later }]).scores[0]
      .time,
    undefined,
  );
  assert.equal(
    parseScores([
      { ...base, time: later },
      { ...base, time: date },
    ]).scores[0].time,
    later,
  );
});
test("上传记录 JSON 可重新导入，保留原始时间来源，不将批次日期当成游玩时间", () => {
  const items = [
    readScore({ ...base, upload_time: date }),
    readScore({ ...base, id: 834, type: "standard", level_index: 4 }),
  ];
  const { scores, preview } = parseScores({ at: date, source: "local", items });
  assert.equal(preview.format, "Quartz 上传记录");
  assert.equal(
    parseScores({ at: date, source: "adx", items }).preview.adx,
    true,
  );
  assert.equal(scores.length, 2);
  assert.equal(preview.timeCounts?.upload, 1);
  assert.equal(preview.timeCounts?.missing, 1);
  assert.equal(preview.timeCounts?.play, 0);
});
test("无效日期不滚入下月，保留下一项有效时间与来源", () => {
  for (const play_time of [
    "2025-02-29",
    "2026-04-31T18:00:00+08:00",
    "2026/2/30 12:30",
    "2026-02",
    "2100-02-29T00:00:00Z",
  ]) {
    assert.equal(readScore({ ...base, play_time }).time, undefined);
    const s = readScore({ ...base, play_time, upload_time: date });
    assert.equal(s.timeSource, "upload");
    assert.equal(s.time, date);
  }
  const leap = readScore({ ...base, play_time: "2024-02-29T23:30:00-05:00" });
  assert.equal(leap.time, "2024-03-01T04:30:00.000Z");
  assert.equal(leap.timeSource, "play");
});
