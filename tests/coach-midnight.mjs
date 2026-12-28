import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 780 },
    timezoneId: "Asia/Shanghai",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(10000);
  await p.route("https://**/*", (r) => r.abort());
  await p.clock.install({ time: new Date("2026-04-15T23:40:00+08:00") });
  await p.goto((process.env.APP || "http://localhost:3000") + "/#train");
  const names = () => p.locator(".coachSong").allTextContents();
  const mark = p.locator(".coachActions button");
  const start = p.locator(".coachStart button");
  await start.click();
  assert.ok(await mark.first().evaluate((el) => el === document.activeElement));
  await mark.first().click();
  await p.getByText("已练习", { exact: true }).waitFor();
  const plan = await names();
  await p.clock.fastForward(25 * 60 * 1000);
  await p.getByText("跨日复盘").waitFor();
  assert.deepEqual(await names(), plan);
  await p.reload();
  await p.getByText("跨日复盘").waitFor();
  assert.deepEqual(await names(), plan);
  await start.click();
  assert.ok(await mark.nth(1).evaluate((el) => el === document.activeElement));
  await mark.nth(1).click();
  await p.getByText(/已练 2\//).waitFor();
  assert.match(await p.locator(".coachLabel").innerText(), /04\.15/);
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "保存复盘并结束", exact: true }).click();
  await p.getByText("今日曲单").waitFor();
  assert.match(await p.locator(".coachLabel").innerText(), /04\.16/);
  await p.locator(".reviewArchive summary").first().click();
  await p.locator(".reviewArchive details summary").first().click();
  await p.getByText("开始训练于 2026-04-15").waitFor();
  console.log(
    "Cross-midnight training, reload, progress, recap and next day passed",
  );
} finally {
  await browser.close();
}
