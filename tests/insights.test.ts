import test from "node:test";
import assert from "node:assert/strict";
import { fitRows, strength, suggestions } from "../shared/insights.ts";
import { openArchive } from "../server/archive.ts";
import { sample } from "../server/demo.ts";
import { songs } from "../server/charts.ts";
import { rating, scoreKey } from "../shared/model.ts";
test("含金量按谱面类型查拟合值并跳过缺失数据", () => {
  const a = sample().scores[0];
  assert.equal(
    fitRows([a, { ...a, type: "standard" }], {
      [a.id + 10000]: [null, null, null, a.ds + 0.1532],
    })[0].gold,
    0.153,
  );
  assert.equal(fitRows([a], {}).length, 0);
  assert.equal(
    strength([a, { ...a, achievement: 99 }])[0].median,
    (99 + a.achievement) / 2,
  );
});
test("推分收益按 B35 B15 各自重新排序验证", () => {
  const p = sample(),
    rows = suggestions(p, songs);
  assert.ok(rows.length);
  for (const { s, target, gain, fresh } of rows) {
    const group = fresh ? p.fresh : p.old;
    const total = group.reduce((n, r) => n + r.ra, 0);
    const next = [
      ...group.filter((r) => scoreKey(s) !== scoreKey(r)).map((r) => r.ra),
      rating(s.ds, target),
    ]
      .sort((a, b) => b - a)
      .slice(0, fresh ? 15 : 35);
    assert.equal(next.reduce((a, b) => a + b, 0) - total, gain);
  }
});
test("上传明细保留较低分，按用户和来源隔离，删档清除历史", () => {
  const db = openArchive(":memory:"),
    s = sample().scores[0];
  for (const achievement of [97, 99, 96])
    db.merge("a", "local", [{ ...s, achievement }], "a");
  const rows = db.history("a", 999);
  assert.equal(rows.length, 3);
  assert.equal(rows[1].improved, 1);
  assert.equal(rows[2].added, 1);
  assert.equal(db.detail("a", 3)[0].achievement, 96);
  assert.equal(db.detail("b", 3), null);
  assert.equal(db.read("a", "local")?.scores[0].achievement, 99);
  db.remove("a", "local");
  assert.equal(db.history("a", 999).length, 0);
  db.close();
});
