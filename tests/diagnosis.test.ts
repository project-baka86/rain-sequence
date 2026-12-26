import test from "node:test";
import assert from "node:assert/strict";
import { axisEvidence, tendency, type AxisData } from "../shared/planner.ts";
import { sample } from "../server/demo.ts";
import { scoreKey } from "../shared/model.ts";
import { workspace } from "../shared/workspace.ts";
test("偏科分析只选相应轴，同段中位数按最近差值排序", () => {
  const p = sample();
  const scores = p.old
    .slice(0, 4)
    .map((s, i) => ({ ...s, achievement: [99, 99.9, 100.5, 99.6][i] }));
  const data = Object.fromEntries(
    scores.map((s, i): [string, AxisData[string]] => [
      scoreKey(s),
      [
        [i === 3 ? 0 : 1, 1, 1, 1, 1, 1],
        3,
        [[0, 99999, 1000000, 990000, 1005000]],
      ],
    ]),
  );
  const { rows } = tendency({ ...p, scores }, data);
  assert.equal(axisEvidence(rows, 0).n, 3);
  assert.equal(axisEvidence(rows, 0).median, 0.1);
  assert.deepEqual(
    axisEvidence(rows, 1).targets.map((t) => t.gap),
    [0.1, 0.4, 1],
  );
  assert.equal(axisEvidence([], 0).median, null);
  assert.equal(
    workspace({
      favorites: [],
      accent: "dragon",
      theme: "dark",
      dashboard: "11101",
    })?.accent,
    "dragon",
  );
});
