import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImport } from "../server/import.ts";
import { exportRows, queryLx, queryDf } from "../server/services.ts";
import { readScore, bestScores } from "../server/charts.ts";

const basic = { id: 1516, type: "dx", level_index: 3, achievements: 100.5 };
test("机台累计次数、成绩合并和本地 JSON 往返，重复档案不累计", async () => {
  const raw = {
    userMusicList: [
      {
        userMusicDetailList: [
          {
            musicId: 11516,
            level: 3,
            achievement: 998233,
            playCount: 183,
            comboStatus: 2,
            syncStatus: 3,
            deluxscoreMax: 2444,
          },
        ],
      },
    ],
  };
  const { scores } = await parseImport(Buffer.from(JSON.stringify(raw)));
  const row = scores[0];
  assert.equal(row.playCount, 183);
  assert.equal(row.id, 1516);
  assert.equal(row.type, "dx");
  assert.equal(row.achievement, 99.8233);
  assert.equal(row.fc, "fcp");
  assert.equal(row.fs, "fsd");
  assert.equal(row.dx, 2444);
  const merged = bestScores([
    row,
    row,
    readScore({ ...basic, pc: 112 }),
    readScore(basic),
  ]);
  assert.equal(merged[0].playCount, 183);
  assert.equal(merged[0].achievement, 100.5);
  assert.equal(readScore(exportRows(merged)[0]).playCount, 183);
  assert.equal(exportRows(merged, false)[0].play_count, undefined);
  for (const invalid of [-3, 1.3, "abc", null])
    assert.equal(
      readScore({ ...basic, playCount: invalid }).playCount,
      undefined,
    );
  assert.equal(readScore({ ...basic, play_count: 0 }).playCount, 0);
});
test("读取远端可选次数，缺失时保持未知", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("lxns.net"))
      return Response.json({
        success: true,
        data: url.endsWith("/scores")
          ? [{ ...basic, play_count: "85" }]
          : { name: "player", friend_code: "123", rating: 234 },
      });
    return Response.json({
      nickname: "player",
      rating: 234,
      records: [{ ...basic, playCount: 66 }],
    });
  });
  assert.equal((await queryLx("", "test-only")).scores[0].playCount, 85);
  assert.equal((await queryDf("", "test-only")).scores[0].playCount, 66);
  assert.equal(readScore(basic, false, true).playCount, undefined);
});
test("档案备份往返保留未标明时间，远端上传不携带本地时间字段", async () => {
  const time = "2025-04-10T00:00:00.000Z";
  for (const timeSource of [undefined, "play", "last", "upload"] as const) {
    const row = { ...readScore(basic), time, timeSource };
    const data = { scores: exportRows([row]) };
    const { scores, preview } = await parseImport(Buffer.from(JSON.stringify(data)));
    assert.equal(scores[0].timeSource, timeSource);
    assert.equal(scores[0].time, time);
    assert.equal(preview.timeCounts?.[timeSource ?? "unknown"], 1);
    assert.deepEqual(exportRows([row], false), exportRows([readScore(basic)], false));
  }
  const batch = {
    source: "local", at: time,
    items: [{ ...basic, time: "bad", timeSource: "play", upload_time: time }],
  };
  const { scores } = await parseImport(Buffer.from(JSON.stringify(batch)));
  assert.equal(scores[0].timeSource, "upload");
  assert.equal(readScore({ ...basic, time }).timeSource, "play");
});
