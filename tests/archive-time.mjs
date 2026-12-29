import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 720 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(16000);
  await p.route("https://**/*", (r) => r.abort());
  const app = process.env.APP || "http://localhost:3000";
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const time = "2025-04-10T00:00:00.000Z";
  const batch = {
    source: "local",
    at: time,
    items: [{ id: 1516, type: "dx", index: 3, achievement: 99, time }],
  };
  async function preview(buffer) {
    await p.goto(app + "/#scores");
    await p.locator(".archiveStart, .scoreRow").first().waitFor();
    await click("上传成绩");
    await click("本地档案");
    await p.locator("input[type=file]").setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer,
    });
    await p.locator(".importTimes").waitFor();
    assert.match(await p.locator(".importTimes").innerText(), /未标明 1 张/);
  }
  await preview(Buffer.from(JSON.stringify(batch)));
  await click("确认上传 1 条");
  await p.locator("dialog[open]").waitFor({ state: "detached" });
  await p.goto(app + "/#settings");
  await click("账号与数据");
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    p.getByText("导出成绩 JSON", { exact: true }).click(),
  ]);
  const buffer = await readFile(await file.path());
  const [score] = JSON.parse(buffer).scores;
  assert.equal(score.time, time);
  assert.equal(score.timeSource, "unknown");
  assert.equal(score.play_time, undefined);
  await preview(buffer);
  console.log(
    "320px legacy batch → archive download → reimport retained unknown timestamp source",
  );
} finally {
  await browser.close();
}
