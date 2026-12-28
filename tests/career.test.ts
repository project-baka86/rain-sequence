import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarDays, career } from "../shared/career.ts";
import { sample } from "../server/demo.ts";

test("出勤日历以周一为起点，覆盖闰日与跨月连续日期", () => {
  const feb = calendarDays("2024-02");
  assert.equal(feb[3], "2024-02-01");
  assert.equal(feb.filter(Boolean).length, 29);
  assert.equal(calendarDays("2026-03").length, 42);
  const p = sample();
  const s = { ...p.scores[0], time: "2024-02-29T23:00:00", fc: "ap" };
  const last = {
    ...s,
    time: "2024-03-01T01:00:00",
    fc: "app",
    timeSource: "last" as const,
  };
  const upload = {
    ...s,
    time: "2024-03-02T01:00:00",
    timeSource: "upload" as const,
  };
  const data = career(
    {
      scores: [s, last, upload, { ...s, time: undefined }],
      recent: [s],
      trend: [],
    },
    [s, { ...s, time: "invalid" }],
  );
  assert.deepEqual([...data.days.keys()], ["2024-02-29", "2024-03-01"]);
  assert.equal(data.skipped, 3);
  assert.equal(data.ordered.length, 2);
  assert.equal(data.streak, 2);
  assert.ok(
    data.milestones.some(
      (x) => x.label === "首次 AP 以上" && x.date === "2024-02-29",
    ),
  );
  assert.ok(!data.milestones.some((x) => x.label === "首次 AP+"));
});
test("Rating 只记录已观测到的突破，按日去重并忽略无效值", () => {
  const data = career({
    scores: [],
    recent: [],
    trend: [
      { date: "2025-02-03", total: 15020 },
      { date: "2025-02-01", total: 14980 },
      { date: "2025-02-02", total: 15000 },
      { date: "2025-02-04", total: 14900 },
      { date: "2025-02-05", total: 15120 },
      { date: "2025-02-05", total: 15121 },
      { date: "invalid", total: 16000 },
    ],
  });
  assert.equal(data.trend.length, 5);
  assert.equal(data.peak, 15121);
  assert.equal(data.milestones.length, 1);
  assert.equal(data.milestones[0].date, "2025-02-02");
  assert.equal(data.days.size, 0);
});
test("同谱相同瞬间跨时区去重，优先近期实绩并排除未来成绩", () => {
  const s = sample().scores[0];
  const best = { ...s, time: "2025-05-01T10:00:00+08:00", fc: "app" };
  const recent = { ...s, time: "2025-05-01T02:00:00Z", fc: "" };
  const data = career({
    scores: [best, { ...s, time: "2025-05-02T02:00:00Z" }],
    recent: [recent],
    trend: [],
  }, [], new Date("2025-05-01T10:00:00Z"));
  assert.deepEqual(data.ordered, [recent]);
  assert.equal(data.skipped, 1);
});
