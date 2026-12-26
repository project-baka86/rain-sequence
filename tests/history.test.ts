import test from "node:test";
import assert from "node:assert/strict";
import { openArchive } from "../server/archive.ts";
import { batch } from "../shared/uploads.ts";

test("上传按来源和本地日筛选所有批次再分页，并保持游标稳定", (t) => {
  const store = openArchive(":memory:");
  t.after(() => store.close());
  const opts = {
    source: "adx",
    from: "2026-12-21T00:00:00+08:00",
    to: "2026-12-22T00:00:00+08:00",
  };
  const last = Number.MAX_SAFE_INTEGER;
  for (let i = 0; i < 50; i++)
    store.record(
      "a",
      batch(
        "adx",
        [],
        [],
        i % 2 ? "2026-12-20T16:00:00.000Z" : "2026-12-21T15:59:59.999Z",
      ),
    );
  for (let i = 0; i < 30; i++)
    store.record("a", batch("local", [], [], "2026-12-20T18:00:00.000Z"));
  store.record("a", batch("adx", [], [], "2026-12-21T16:00:00.000Z"));
  store.record("b", batch("adx", [], [], "2026-12-21T08:00:00.000Z"));
  assert.equal(store.history("a", last).length, 25);
  const first = store.historyPage("a", last, opts);
  assert.ok(first.more);
  assert.equal(first.rows.length, 25);
  assert.equal(first.rows[0].id, 50);
  store.record("a", batch("adx", [], [], "2026-12-21T09:00:00.000Z"));
  const second = store.historyPage("a", Number(first.rows.at(-1)?.id), opts);
  assert.equal(second.more, false);
  assert.equal(second.rows.length, 25);
  assert.equal(second.rows[0].id, 25);
  assert.equal(second.rows.at(-1)?.id, 1);
  assert.deepEqual(store.historyPage("a", last, { source: "df" }), {
    rows: [],
    more: false,
  });
  assert.throws(
    () => store.historyPage("a", last, { from: "bad" }),
    /时间无效/,
  );
  assert.throws(
    () => store.historyPage("a", last, { from: opts.to, to: opts.from }),
    /时间范围/,
  );
  assert.throws(() => store.historyPage("a", -1), /游标/);
});
