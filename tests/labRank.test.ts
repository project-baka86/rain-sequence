import assert from "node:assert/strict";
import test from "node:test";
import {
  rankCandidates,
  variantRank,
  rankCommand,
  type LabQuery,
} from "../shared/labRank.ts";
import { rating, type Score } from "../shared/model.ts";
import { sample } from "../server/demo.ts";
import { songs } from "../server/charts.ts";
const p = sample();
const options: LabQuery = {
  mode: "actual",
  all: false,
  level: "",
  difficulty: "",
  version: "",
  charter: "",
};
test("变体榜单命令支持全角字符、评级和门槛", () => {
  assert.deepEqual(rankCommand("寸止 Ｂ５０ 100%"), {
    mode: "near",
    all: false,
    threshold: 100,
  });
  assert.equal(rankCommand("锁血b50 SSS+").threshold, 100.5);
  assert.equal(rankCommand("a50").all, true);
  assert.equal(rankCommand("合作b50").mode, "coop");
  assert.equal(rankCommand("AP50").mode, "ap");
  assert.equal(rankCommand("谱师b50").mode, "charter");
});
test("拟合榜重排、理想榜只升一级，不改原成绩", () => {
  const s = {
    ...p.scores[0],
    type: "dx" as const,
    index: 3,
    achievement: 99.5,
    ds: 14,
    ra: rating(14, 99.5),
    isNew: false,
  };
  const candidates = rankCandidates({ ...p, scores: [s] }, songs, {
    [s.id + 10000]: [null, null, null, 14.5],
  });
  const fit = variantRank(candidates, { ...options, mode: "fit" });
  assert.equal(fit.total, rating(14.5, 99.5));
  assert.equal(fit.baseline, s.ra);
  const ideal = variantRank(candidates, { ...options, mode: "ideal" });
  assert.equal(ideal.total, rating(14, 100));
  assert.equal(s.achievement, 99.5);
  assert.equal(s.ds, 14);
  assert.equal(
    variantRank(rankCandidates(p, songs, {}), options).total,
    p.oldTotal + p.newTotal,
  );
});
test("寸止与锁血不重叠，FC 包含 AP，A50 不分组", () => {
  const scores: Score[] = [99.9, 99.9999, 100, 100.0999, 100.1].map(
    (achievement, i) => ({
      ...p.scores[0],
      id: i + 1,
      achievement,
      fc: ["fc", "fcp", "ap", "app", ""][i],
    }),
  );
  const candidates = rankCandidates({ ...p, scores }, songs, {});
  const count = (mode: LabQuery["mode"]) =>
    variantRank(candidates, { ...options, mode, threshold: 100, spread: 0.1 })
      .count;
  assert.equal(count("near"), 2);
  assert.equal(count("edge"), 2);
  assert.equal(count("fc"), 4);
  assert.equal(count("ap"), 2);
  assert.equal(
    variantRank(rankCandidates(p, songs, {}), { ...options, all: true })
      .groups[0].best.length,
    50,
  );
});
test("合作榜按谱面去重、标记贡献者，谱师筛选只匹配指定署名", () => {
  const s = p.scores[0];
  const second = { ...s, ra: s.ra + 1 };
  const song = structuredClone(songs.find((x) => x.id === s.id)!);
  song.difficulties[s.type].find((d) => d.difficulty === s.index)!.charter =
    "TEST";
  const candidates = rankCandidates(
    { ...p, scores: [s] },
    [song],
    {},
    { ...p, scores: [second] },
  );
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].partner, true);
  assert.equal(
    variantRank(candidates, { ...options, mode: "charter", charter: "TEST" })
      .total,
    second.ra,
  );
  assert.equal(
    variantRank(candidates, { ...options, mode: "charter", charter: "OTHER" })
      .count,
    0,
  );
});
