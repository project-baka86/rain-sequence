import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const base = process.env.APP || "http://localhost:3000";
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 850 } });
  await useProfile(p);
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  const label = (name) => p.getByLabel(name, { exact: true });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const check = async () =>
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.goto(base + "/#scores", { waitUntil: "domcontentloaded" });
  await click("更多筛选");
  await label("连击标记").selectOption("fcp");
  await label("谱面类型").selectOption("dx");
  await label("Rating下限").fill("326");
  await label("定数上限").fill("14.5");
  await label("达成率 %下限").fill("100.8");
  await p
    .locator(".scoreRow")
    .filter({ hasText: "Aegleseeker" })
    .first()
    .waitFor();
  await check();
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + "/score-filter.png" });
  await label("Rating上限").fill("300");
  await p.getByRole("alert").waitFor();
  assert.equal(await p.locator(".scoreRow").count(), 0);
  await click("全部重置");
  assert.equal(await p.locator(".scoreRow").count(), 15);
  await p.goto(base + "/#songs", { waitUntil: "domcontentloaded" });
  await label("搜索曲库").fill("快乐合成器");
  await click("更多筛选");
  await label("日版收录版本").selectOption("BUDDiES PLUS");
  await label("难度").selectOption("3");
  await label("定数下限").fill("12.8");
  await label("定数上限").fill("12.8");
  await click("可预览");
  await p.locator(".songTile a").first().waitFor();
  assert.equal(
    await p.locator(".songTile a").first().getAttribute("href"),
    "#preview?song=44&kind=dx&diff=5",
  );
  await label("谱面类型").selectOption("standard");
  assert.equal(await p.locator(".songTile").count(), 0);
  await click("全部重置");
  await click("有成绩");
  await click("无成绩");
  assert.equal(
    await p
      .getByRole("button", { name: "有成绩", exact: true })
      .getAttribute("aria-pressed"),
    "false",
  );
  await check();
  await p.setViewportSize({ width: 1280, height: 900 });
  await click("全部重置");
  await label("难度").selectOption("3");
  await label("定数下限").fill("13.7");
  await label("定数上限").fill("14.5");
  await click("可预览");
  await check();
  await p.waitForTimeout(550);
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + "/library-filter.png" });
  console.log("Score and song filters passed");
} finally {
  await browser.close();
}
