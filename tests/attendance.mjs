import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 740 },
    timezoneId: "Asia/Shanghai",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(18000);
  await p.clock.setFixedTime(new Date("2025-05-01T04:00:00Z"));
  await p.route("https://**/*", (r) => r.abort());
  await p.route("**/api/demo", async (r) => {
    const data = await (await r.fetch()).json();
    const [a, b, c, d, e] = data.scores;
    data.scores = [
      { ...a, time: "2025-05-01T10:00:00+08:00", fc: "app" },
      { ...b, time: "2025-05-01T10:05:00+08:00", fc: "", timeSource: "last" },
      { ...c, time: "2025-05-01T10:10:00+08:00", timeSource: "upload" },
      { ...d, time: "2025-05-01T16:00:00+08:00" },
      { ...e, time: "2027-01-01T00:00:00Z" },
    ];
    data.recent = [
      { ...a, time: "2025-05-01T02:00:00Z", fc: "", timeSource: "play" },
    ];
    data.trend = [{ date: "2028-01-01", total: 17000 }];
    await r.fulfill({ json: data });
  });
  await p.goto((process.env.APP || "http://localhost:3185") + "/#overview");
  await p.getByRole("button", { name: "今日出勤", exact: true }).click();
  const dialog = p.locator("dialog[open]");
  await dialog.getByText("1 天 · 2 条游玩记录").waitFor();
  assert.match(await dialog.innerText(), /FC 以上 0.*AP 以上 0/);
  assert.match(await dialog.innerText(), /连续游玩时长约 5 分钟/);
  assert.match(await dialog.innerText(), /最后游玩时间/);
  await dialog.getByRole("button", { name: "年度报告", exact: true }).click();
  assert.deepEqual(await dialog.locator("option").allTextContents(), ["2025"]);
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await p.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      HTMLCanvasElement.prototype.toBlob = original;
      callback(null);
    };
  });
  const save = dialog.getByText("导出报告 PNG");
  await save.click();
  await dialog.getByText("报告导出失败，请重试。").waitFor();
  const [file] = await Promise.all([p.waitForEvent("download"), save.click()]);
  assert.equal(file.suggestedFilename(), "Quartz-年度报告-2025-01-01.png");
  const bytes = await readFile(await file.path());
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 1400);
  assert.equal(await dialog.getByRole("alert").count(), 0);
  console.log(
    "320px report: time zones, future dates, recent FC and years passed",
  );
} finally {
  await browser.close();
}
