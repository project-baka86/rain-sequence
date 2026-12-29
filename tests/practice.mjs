import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 840 } });
  await useProfile(p);
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3108") + "/#best");
  for (const text of [
    "底力分析",
    "含金量",
    "含水量",
    "等级完成表",
    "牌子进度",
    "推分推荐",
    "练习清单",
  ]) {
    await p.getByRole("button", { name: text, exact: true }).click();
    await p.locator(".insightBody").waitFor();
    if (text === "底力分析") assert(await p.locator(".strengthRow").count());
    if (text === "推分推荐")
      await p.locator(".practiceRow button:nth-child(2)").first().click();
    if (text === "练习清单" || text === "含金量")
      assert(await p.locator(".practiceRow").count());
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("推分模拟");
  await click("规划路线");
  assert.ok(await p.locator(".insightBody input[type=range]").count());
  await click("分享成绩");
  await click("匿名分享");
  const wait = p.waitForEvent("download", { timeout: 25000 });
  await click("导出高清 PNG");
  const d = await wait;
  assert.equal(d.suggestedFilename(), "Quartz-B50.png");
  const buf = await (await import("node:fs/promises")).readFile(await d.path());
  assert.equal(buf.readUInt32BE(16), 2240);
  assert.equal(buf.readUInt32BE(20), 2370);
  await p.goto((process.env.APP || "http://localhost:3108") + "/#overview");
  await click("今日出勤");
  await p.getByText("导出报告 PNG").waitFor();
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log("9 practice panels, PNG export and reports passed");
} finally {
  await browser.close();
}
