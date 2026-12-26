import { test } from "node:test";
import assert from "node:assert/strict";
import { goalStatus, tint } from "../shared/goal.ts";
import { sample } from "../server/demo.ts";
test("染色表与牌子目标按同谱连击及同步独立判定", () => {
  const s = {
    ...sample().scores[0],
    achievement: 99.9999,
    fc: "app",
    fs: "fsdp",
  };
  for (const target of ["神", "极", "舞舞", "霸", "AP", "FC", "FDX"])
    assert.equal(goalStatus(target, s).ok, true);
  assert.equal(goalStatus("将", s).detail, "差 0.0001%");
  assert.equal(goalStatus("将", { ...s, achievement: 100 }).ok, true);
  assert.equal(goalStatus("神", { ...s, fc: "fcp" }).ok, false);
  assert.equal(goalStatus("舞舞", { ...s, fs: "fsp" }).ok, false);
  assert.equal(tint("评级", s)[0], "SS+");
  assert.equal(tint("连击", s)[0], "AP+");
  assert.equal(tint("同步", s)[0], "FDX+");
  assert.equal(tint("目标", undefined)[0], "未知");
  assert.equal(goalStatus("极").priority, Infinity);
});
