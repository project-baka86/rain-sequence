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
        ? "&inote_4=(120){4}1,2,3,4,5,6,7,8,1,2,3,4,5h[1:1],E\n&inote_5=(120){4}1,2,3,4,5,6,7,8,1,2,3,4,5h[1:1],E"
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
  const savedRate = page.getByLabel("收藏倍速");
  const playerRate = page.getByLabel("播放速度", { exact: true });
  await page.getByLabel("练习备注").fill("左手");
  assert.equal(await savedRate.inputValue(), "");
  await savedRate.selectOption("0.75");
  assert.equal(await playerRate.inputValue(), "1");
  assert.ok(
    await page
      .locator(".drillEdit")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  assert.ok(await page.getByRole("button", { name: "收藏区间" }).isDisabled());
  await click("A 延后 0.1 秒");
  assert.match(await page.locator(".drillEdit").innerText(), /0:00.10/);
  assert.equal(await page.getByLabel("练习备注").inputValue(), "左手");
  await click("保存备注");
  await click("编辑备注");
  assert.equal(await savedRate.inputValue(), "0.75");
  await page.getByLabel("练习备注").fill("右手接星星");
  await click("保存备注");
  await page.reload();
  await page.locator(".drills summary").click();
  assert.match(await page.locator(".drillMark time").innerText(), /0\.75×/);
  await page.getByText("右手接星星", { exact: true }).click();
  assert.equal(await playerRate.inputValue(), "0.75");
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
  await playerRate.selectOption("1.25");
  await page.getByText("短切", { exact: true }).click();
  assert.equal(await playerRate.inputValue(), "1.25");
  assert.match(await page.locator(".drills summary").innerText(), /0.10 秒/);
  assert.equal(await page.locator(".scrub input").inputValue(), "5");
  const backward = page.getByRole("button", { name: "−1 帧", exact: true });
  const forward = page.getByRole("button", { name: "+1 帧", exact: true });
  assert.ok(await backward.isDisabled());
  await forward.click();
  assert.ok(await backward.isEnabled());
  await click("定位到 B");
  assert.ok(await forward.isDisabled());
  assert.equal(await page.locator(".scrub input").inputValue(), "5.1");
  await click("B 延后 0.1 秒");
  await click("收藏区间");
  await page.getByLabel("练习备注").fill("第二段");
  assert.ok(await page.getByRole("button", { name: "编辑备注" }).isDisabled());
  await page.getByText("短切", { exact: true }).click();
  assert.match(await page.locator(".drillEdit").innerText(), /0:05.20/);
  assert.ok(
    await page.getByRole("button", { name: "移除区间" }).first().isDisabled(),
  );
  await click("保存备注");
  const marks = page.locator(".drillMark b");
  assert.match(
    await page.locator(".drillMark time").last().innerText(),
    /0:05.20/,
  );
  await click("编辑备注");
  await page.getByLabel("练习备注").fill("不保存");
  await page.locator(".drillEdit").getByText("取消").click();
  assert.deepEqual(await marks.allTextContents(), ["短切", "第二段"]);
  await click("移除区间");
  await click("移除区间");
  await click("撤销移除（2）");
  assert.deepEqual(await marks.allTextContents(), ["第二段"]);
  await click("撤销移除（1）");
  assert.deepEqual(await marks.allTextContents(), ["短切", "第二段"]);
  await page.reload();
  await page.locator(".drills summary").click();
  assert.deepEqual(await marks.allTextContents(), ["短切", "第二段"]);
  await click("移除区间");
  await page.goto(page.url().replace("diff=5", "diff=4"));
  await page.locator(".drills details:not([open]) summary").click();
  assert.equal(await marks.count(), 0);
  assert.equal(await page.getByRole("button", { name: /撤销移除/ }).count(), 0);
  console.log(
    "320px drills, short loop, multi-undo, persistence and difficulty isolation passed",
  );
} finally {
  await browser.close();
}
