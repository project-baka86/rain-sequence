import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, deflateSync, gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { parseImport } from "../server/import.ts";
import { openArchive } from "../server/archive.ts";
import { queryLx, queryDf, submit } from "../server/services.ts";
import { rating, grade } from "../shared/model.ts";
import { songs } from "../server/charts.ts";
const adx = readFileSync("tests/fixtures/adx-example.json");
const example = readFileSync("tests/fixtures/example.json");
test("整合曲库包含补充曲及标准、DX 双谱", () => {
  assert(songs.length >= 1500);
  assert(
    songs.some((s) => s.difficulties.dx.some((d) => d.origin === "Miruku")),
  );
  assert(
    songs.some(
      (s) => s.difficulties.standard.length && s.difficulties.dx.length,
    ),
  );
});
test("评级边界和 Rating 封顶", () => {
  assert.equal(grade(99.5), "SS+");
  assert.equal(grade(100.4999), "SSS");
  assert.equal(rating(14.5, 101), 326);
});
for (const [name, bytes] of Object.entries({
  json: adx,
  raw: deflateRawSync(adx),
  gzip: gzipSync(adx),
  zlib: deflateSync(adx),
})) {
  test("ADX " + name, async () => {
    const result = await parseImport(bytes);
    assert.equal(result.preview.count, 2);
    assert.equal(result.scores[0].index, 3);
    assert.equal(result.scores[0].id, 1687);
  });
}
test("拒绝空数据、超范围成绩", async () => {
  await assert.rejects(parseImport(Buffer.from("{}")));
  await assert.rejects(
    parseImport(Buffer.from('[{"id":834,"level_index":3,"achievements":102}]')),
  );
});
test("同谱保留最高成绩，不同用户与来源相互隔离", async () => {
  const archive = openArchive(":memory:");
  const { scores } = await parseImport(example);
  archive.merge("test", "local", scores, "玩家");
  archive.merge(
    "test",
    "local",
    scores.map((s) => ({ ...s, achievement: 95 })),
    "",
  );
  assert.equal(archive.read("test", "local")?.scores[0].achievement, 100.8321);
  assert.equal(archive.read("test", "adx"), undefined);
  assert.equal(archive.read("test2", "local"), undefined);
  archive.close();
});
test("模拟验证两个服务的读取、鉴权与上传字段", async (t) => {
  const { scores } = await parseImport(example);
  const records = JSON.parse(example.toString()).scores;
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, opt: RequestInit) => {
      const body = JSON.parse(String(opt.body || "null"));
      const headers = opt.headers as Record<string, string>;
      if (url.includes("lxns.net")) {
        assert.equal(headers["X-User-Token"], "test-key");
        if (body) assert.equal(body.scores.length, 2);
        return Response.json({
          success: true,
          data: url.endsWith("/player")
            ? { name: "test", friend_code: 123, rating: 100 }
            : records,
        });
      }
      if (url.endsWith("update_records")) {
        assert.equal(headers["Import-Token"], "test-key");
        assert.equal(body[0].song_id, 11516);
        return Response.json({ success: true });
      }
      return Response.json({
        nickname: "test",
        rating: 123,
        charts: { sd: [], dx: records },
      });
    },
  );
  assert.equal((await queryLx("", "test-key")).scores.length, 2);
  assert.equal((await queryDf("player")).fresh.length, 2);
  await submit("lxns", "test-key", scores);
  await submit("df", "test-key", scores);
  assert.equal(mock.mock.callCount(), 5);
});
test("跳过原因覆盖全部记录，示例保留展开后序号且最多六条", async () => {
  const valid = { id: 1516, type: "dx", level_index: 3, achievements: 100 };
  const { preview } = await parseImport(Buffer.from(JSON.stringify([
    valid, ...Array(7).fill({ ...valid, achievements: 102 }), {},
  ])));
  assert.equal(preview.skipped, 8);
  assert.equal(preview.failures.length, 6);
  assert.match(preview.failures[0], /^第 2 条 · 1516/);
  assert.deepEqual(preview.skipReasons, [
    { reason: "达成率应在 0 至 101 之间", count: 7 },
    { reason: "难度无效", count: 1 },
  ]);
});
test("异常曲名、谱面类型和徽章仅跳过该条，不能覆盖有效成绩", async () => {
  const valid = { id: 1516, type: "dx", level_index: 3, achievements: 99 };
  const malformed = [
    { title: { toString: null } },
    { type: ["dx"] },
    { fc: ["app"] },
    { fs: ["fsdp"] },
  ].map((bad) => ({ ...valid, achievements: 101, ...bad }));
  const { scores, preview } = await parseImport(
    Buffer.from(JSON.stringify([...malformed, valid])),
  );
  assert.equal(preview.skipped, 4);
  assert.equal(preview.duplicates, 0);
  assert.equal(scores[0].achievement, 99);
  assert.equal(scores[0].fc, "");
  assert.equal(scores[0].fs, "");
  await assert.rejects(
    parseImport(Buffer.from(JSON.stringify(malformed))),
    /没有可导入的成绩。第 1 条 · 1516 · 曲名格式无效/,
  );
});
