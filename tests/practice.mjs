import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 840 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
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
  console.log("7 practice panels passed");
} finally {
  await browser.close();
}
