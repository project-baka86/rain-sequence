import test from "node:test";
import assert from "node:assert/strict";
import { profileSegments, rhythm } from "../shared/research.ts";
test("谱面研究室按实际秒数分段，同刻音符单计，排除长押尾部与超界事件", () => {
  const events = [
    "tap",
    "touch",
    "slide",
    "hold-start",
    "hold-end-simultaneous",
    "touch-hold-end",
    "touch-hold-start",
    "break",
    "tap",
    "tap",
  ].map((type, i) => ({ type, time: [0, 0, 2, 3, 3, 4, 4, 5, -1, 10][i] }));
  const [left, right] = profileSegments({ duration: 10, events }, 5);
  assert.deepEqual(left, {
    from: 0,
    to: 5,
    total: 5,
    tap: 1,
    touch: 2,
    slide: 1,
    hold: 1,
    rate: 1,
  });
  assert.equal(right.total, 1);
  assert.equal(right.rate, 0.2);
});
test("极短尾段合并并使用实际时长，单段与非法时长不会导致无效切片", () => {
  const data = { duration: 10.3, events: [{ time: 10.1, type: "slide" }] };
  const sections = profileSegments(data, 5);
  assert.equal(sections.length, 2);
  assert.equal(sections[1].slide, 1);
  assert.equal(sections[1].to, 10.3);
  assert.equal(profileSegments({ ...data, duration: 0.5 }, 5).length, 1);
  assert.equal(profileSegments({ ...data, duration: Infinity }, 5).length, 0);
});
test("节奏条按等长时间窗映射密度，空窗保留，边界不重复，长谱最多一百格", () => {
  const events = [0, 0.25, 1, 2, 3, 4, 5].map((time, i) => ({
    time,
    type: i === 3 ? "hold-end" : "tap",
  }));
  assert.deepEqual(rhythm({ duration: 5, events }), [2, 1, 0, 1, 1]);
  assert.equal(rhythm({ duration: 150, events }).length, 100);
});
