import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1340, height: 1050 } });
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.goto(
    (process.env.APP || "http://localhost:3000") +
      "/#preview?song=1516&kind=dx&diff=5",
    { waitUntil: "domcontentloaded" },
  );
  await click("技巧雷达");
  await p.locator(".disc canvas").waitFor();
  assert.equal(await p.locator(".skillPlot text").count(), 14);
  await p.waitForTimeout(700);
  if (process.env.SHOTS)
    await p.screenshot({
      path: process.env.SHOTS + "/analysis-radar.png",
      fullPage: true,
    });
  await click("谱面评价");
  assert.equal(await p.locator(".trait").count(), 5);
  await p.setViewportSize({ width: 390, height: 840 });
  await click("难点");
  await p
    .getByLabel("难点类型")
    .selectOption({
      label: await p.locator(".patternOptions option").nth(1).innerText(),
    });
  await click("原始顺序");
  assert((await p.locator(".patternRows article").count()) > 0);
  await p.waitForTimeout(400);
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  if (process.env.SHOTS)
    await p
      .locator(".report")
      .screenshot({ path: process.env.SHOTS + "/analysis-patterns.png" });
  console.log("Real RainCore analysis passed");
} finally {
  await browser.close();
}
