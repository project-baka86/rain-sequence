import test from "node:test";
import assert from "node:assert/strict";
import { songs } from "../server/charts.ts";
import { sample } from "../server/demo.ts";
import { targetPlan } from "../shared/coachTarget.ts";
import { simulate, type Plan } from "../shared/planner.ts";
import { rating } from "../shared/model.ts";

test("目标 Rating 曲单按组合达标即止，六曲上限不虚报收益", () => {
  const p = sample();
  const base = simulate(p, []);
  for (const diff of [1, 18, 10000]) {
    const { items, total } = targetPlan(
      p,
      songs,
      base + diff,
      (s) => s.id % 2 === 0,
    );
    if (diff < 10000) assert.ok(total >= base + diff);
    else {
      assert.ok(total < base + diff);
      assert.equal(items.length, 6);
    }
    assert.equal(new Set(items.map((i) => i.s.id)).size, items.length);
    const plans: Plan[] = [];
    for (const [i, item] of items.entries()) {
      const { s, target, gain, stage } = item;
      assert.equal(stage, Math.floor(i / 2));
      assert.ok(target > s.achievement && target <= 100.5);
      const step = { s, target, fresh: s.isNew };
      const old = simulate(p, plans);
      assert.ok(old < base + diff);
      assert.equal(gain, simulate(p, [step]) - base);
      plans.push(step);
      assert.ok(simulate(p, plans) > old);
    }
    assert.equal(total, simulate(p, plans));
  }
});
test("目标已达、无匹配谱面、封顶或无效目标时不生成训练", () => {
  const p = sample();
  const total = simulate(p, []);
  const empty = { items: [], total };
  assert.deepEqual(targetPlan(p, songs, total), empty);
  assert.deepEqual(targetPlan(p, [], total + 5), empty);
  assert.deepEqual(targetPlan(p, songs, NaN), empty);
  assert.deepEqual(
    targetPlan(
      { ...p, scores: [{ ...p.old[0], achievement: 100.5 }] },
      songs,
      total + 5,
    ),
    empty,
  );
});
test("多首冲击同一末位时，已被抬高的门槛会排除不再涨分的候选", () => {
  const demo = sample();
  const ref = demo.old
    .slice(0, 35)
    .map((s, i) => ({ ...s, isNew: false, ra: i === 34 ? 270 : 350 }));
  const scores = demo.scores
    .filter((s) => !ref.some((x) => x.id === s.id))
    .slice(0, 20)
    .map((s) => ({
      ...s,
      ds: 13,
      achievement: 100.4,
      ra: rating(13, 100.4),
      isNew: false,
    }));
  const p = { ...demo, old: ref, fresh: [], scores };
  const base = simulate(p, []);
  const plan = targetPlan(p, songs, base + 100);
  assert.equal(plan.items.length, 1);
  assert.equal(plan.total - base, rating(13, 100.5) - 270);
});
