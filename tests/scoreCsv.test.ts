import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreCsv } from "../shared/scoreCsv.ts";
import type { Score } from "../shared/model.ts";
test("成绩 CSV 保留次序、精度、时间来源并转义曲名", () => {
  const s: Score = {
    id: 42,
    title: '曲,"名"',
    type: "dx",
    index: 3,
    level: "14+",
    ds: 14.8,
    achievement: 100.5,
    ra: 333,
    dx: 2500,
    fc: "fc",
    fs: "",
    isNew: false,
    timeSource: "upload",
    time: "2026-01-01",
  };
  const csv = scoreCsv([s, { ...s, id: 11, title: "  =1+1", time: undefined }]);
  assert(csv.startsWith("\ufeff曲目"));
  assert(
    csv.includes(
      '42,"曲,""名""","DX","Master","14+",14.8,"100.5000","SSS+",333,2500,"fc","","","上传","2026-01-01"\r\n11,"\'  =1+1"',
    ),
  );
  assert(csv.endsWith(',"","",""\r\n'));
});
