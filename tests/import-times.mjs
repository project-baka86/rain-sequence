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
  await p.locator(".scoreRow").first().waitFor();
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("上传成绩");
  await click("本地档案");
  const row = { id: 1516, type: "dx", level_index: 3, achievements: 100 };
  const rows = [
    { ...row, play_time: "", upload_time: "2026-04-05T00:00:00Z" },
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
  await click("重选");
  await click("AstroDX");
  await input.setInputFiles("public/adx-example.json");
  await info.waitFor();
  assert.match(await info.innerText(), /无时间 2 张/);
  assert(!/上传 1 张/.test(await info.innerText()));
  console.log(
    "320px local and ADX time summary, deduplication and file reset passed",
  );
} finally {
  await browser.close();
}
