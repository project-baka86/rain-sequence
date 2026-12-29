import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 720 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(10000);
  await p.route("https://**/*", (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3000") + "/#scores");
  await p.locator(".archiveStart, .scoreRow").first().waitFor();
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("上传成绩");
  await click("本地档案");
  const row = { id: 1516, type: "dx", level_index: 3, achievements: 100 };
  const rows = [
    {
      ...row,
      play_count: 5,
      play_time: "2025-02-29T12:00:00+08:00",
      upload_time: "2026-04-05T00:00:00Z",
    },
    row,
    { ...row, id: 834, type: "standard", level_index: 4, time: 0 },
  ];
  const input = p.locator("dialog input[type=file]");
  await input.setInputFiles({
    name: "test.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(rows)),
  });
  const info = p.locator(".importTimes");
  await info.waitFor();
  assert.match(await info.innerText(), /上传 1 张 · 无时间 1 张/);
  assert(
    await info.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().right <= innerWidth,
    ),
  );
  const dx = p.locator(".preview > div").filter({ hasText: "Aegleseeker" });
  assert.match(await dx.innerText(), /DX · #1516/);
  assert.match(await dx.innerText(), /游玩 5 次/);
  assert.match(await dx.innerText(), /上传时间/);
  assert.match(await dx.innerText(), /100.0000%/);
  const sd = p.locator(".preview > div").filter({ hasText: "#834" });
  assert.match(await sd.innerText(), /SD · #834/);
  assert.match(await sd.innerText(), /未提供时间/);
  for (const width of [320, 390, 1024]) {
    await p.setViewportSize({ width, height: 760 });
    assert.ok(
      await p
        .locator(".preview")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            [...el.children].every(
              (row) =>
                row.querySelector("b").getBoundingClientRect().right <=
                row.querySelector(".importAch").getBoundingClientRect().left,
            ),
        ),
    );
  }
  await p.setViewportSize({ width: 320, height: 720 });
  await click("重选");
  await input.setInputFiles({
    name: "scores".repeat(25) + ".json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([
      row, ...Array(7).fill({ title: "a".repeat(80) }), { ...row, dx: -1 }, { ...row, fc: ["app"] },
    ])),
  });
  const details = p.locator(".skipDetails");
  await details.locator("summary").click();
  assert.match(await details.innerText(), /难度无效 · 7 条/);
  assert.match(await details.innerText(), /DX 分数无效 · 1 条/);
  assert.match(await details.innerText(), /FC 或 FS 标记无效 · 1 条/);
  assert.match(await details.innerText(), /仅列出前 6 条/);
  assert.match(await details.innerText(), /第 2 条/);
  assert(await p.locator("dialog").evaluate(el => el.scrollWidth <= el.clientWidth));
  await click("重选");
  await click("AstroDX");
  await input.setInputFiles("tests/fixtures/adx-example.json");
  await info.waitFor();
  assert.match(await info.innerText(), /无时间 2 张/);
  assert(!/上传 1 张/.test(await info.innerText()));
  console.log(
    "320px local and ADX time summary, deduplication and file reset passed",
  );
} finally {
  await browser.close();
}
