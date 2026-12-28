import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 760 },
    serviceWorkers: "block",
  });
  page.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  page.setDefaultTimeout(13000);
  await page.route("https://assets2.lxns.net/**", (r) => r.abort());
  await page.route("https://raincore1115.github.io/**", (r) =>
    r.fulfill({
      body: r.request().url().includes("/simai/")
        ? "&inote_5=(120){4}1,2,3,4,5,6,7,8,1,2,3,4,5h[1:1],E"
        : "{}",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.goto(
    (process.env.APP || "http://localhost:3000") +
      "/#preview?song=1516&kind=dx&diff=5",
  );
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.locator(".drills summary").click();
  await click("设为 B");
  await page.getByText(/区间应在歌曲内/).waitFor();
  await click("前进五秒");
  await click("设为 B");
  await click("A 延后 0.1 秒");
  await click("收藏区间");
  await page.getByLabel("练习备注").fill("左手");
  await click("保存备注");
  await click("编辑备注");
  await page.getByLabel("练习备注").fill("右手接星星");
  await click("保存备注");
  await page.reload();
  await page.locator(".drills summary").click();
  await page.getByText("右手接星星", { exact: true }).click();
  assert.equal(
    await page
      .getByRole("button", { name: "AB 循环" })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.locator(".scrub input").inputValue(), "0.1");
  assert.ok(
    await page
      .locator(".drills")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await click("移除区间");
  assert.equal(await page.locator(".drillMark").count(), 0);
  // 5.1 - 5 is slightly below 0.1 in floating point.
  await click("B 延后 0.1 秒");
  await click("A 提前 0.1 秒");
  await click("前进五秒");
  await click("设为 A");
  await page.getByText(/循环中 · 0.10 秒/).waitFor();
  await click("收藏区间");
  await page.getByLabel("练习备注").fill("短切");
  await click("保存备注");
  await page.reload();
  await page.locator(".drills summary").click();
  assert.equal(await page.locator(".drillMark").count(), 1);
  await page.getByText("短切", { exact: true }).click();
  assert.match(await page.locator(".drills summary").innerText(), /0.10 秒/);
  assert.equal(await page.locator(".scrub input").inputValue(), "5");
  await click("定位到 B");
  assert.equal(await page.locator(".scrub input").inputValue(), "5.1");
  console.log(
    "320px drill controls, range guard, mark rename, recall and delete passed",
  );
} finally {
  await browser.close();
}
