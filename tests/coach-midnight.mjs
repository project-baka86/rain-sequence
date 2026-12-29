import { useProfile } from "./use-profile.mjs";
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
  await useProfile(p);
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
  const filter = p.getByLabel("复盘筛选");
  const rows = p.locator(".reviewRows > div");
  await filter.selectOption("pending");
  assert.equal(await rows.count(), plan.length - 1);
  await filter.selectOption("short");
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /(DX|SD) · .* · 已练习/);
  await filter.selectOption("met");
  await p.getByText("没有符合条件的谱面").waitFor();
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
  await filter.selectOption("short");
  assert.equal(await rows.count(), 2);
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await p.evaluate(() => {
    const key = Object.keys(localStorage).find((k) =>
      k.endsWith(".coach.recaps"),
    );
    const data = JSON.parse(localStorage.getItem(key));
    delete data[0].rows[0].key;
    localStorage.setItem(key, JSON.stringify(data));
  });
  await p.reload();
  await p.locator(".reviewArchive summary").first().click();
  await p.locator(".reviewArchive details summary").first().click();
  assert.equal(await rows.count(), plan.length);
  assert.equal(await rows.first().locator("small").innerText(), "已练习");
  console.log(
    "Cross-midnight training, reload, progress, recap and next day passed",
  );
} finally {
  await browser.close();
}
