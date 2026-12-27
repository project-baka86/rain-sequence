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
