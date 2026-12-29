import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const root = process.env.APP || "http://localhost:3000";
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 800 },
    serviceWorkers: "block",
  });
  await useProfile(page);
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await page.route("https://assets2.lxns.net/**", (r) => r.abort());
  let firstReport = true;
  await page.route("https://raincore1115.github.io/**", (r) =>
    r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      body: r.request().url().includes("/simai/")
        ? "&inote_5=(120){4}1,2,3,4,5,6,7,8,E"
        : JSON.stringify({
            configAnalysis: firstReport
              ? { totalNotes: {} }
              : {
                  totalNotes: 8,
                  difficultyTag: {
                    estimatedLevel: 13.5,
                    topFeatures: [
                      null,
                      { value: 1 },
                      { name: "tapRatio", label: "单点", value: 0.25 },
                    ],
                  },
                  evaluationAxes: [null, { label: "速度", score: 75 }],
                  radarAxes: "bad",
                  patterns: [
                    null,
                    {
                      label: "交互",
                      measure: 1,
                      beat: 4,
                      details: "test",
                      id: "a",
                    },
                    {
                      label: "扫键",
                      measure: 4,
                      beat: 8,
                      details: "test",
                      id: "b",
                    },
                    {
                      label: "交互",
                      measure: 4,
                      beat: 9,
                      details: "test",
                      id: "c",
                    },
                  ],
                },
          }),
    }),
  );
  await page.goto(root + "/#best?show=share");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const preview = () =>
    page.locator(".studioPreview canvas").evaluate((c) => c.toDataURL());
  const writes = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") writes.push(r.url());
  });
  await click("暮樱");
  await page.getByLabel("姓名框").selectOption("胶囊");
  await page.getByLabel("称号", { exact: true }).fill("custom title");
  await click("匿名分享");
  await page.locator(".studioExport:enabled").waitFor();
  const anonymous = await preview();
  await click("匿名分享");
  await page.getByLabel("上传背景").setInputFiles("public/app-192.png");
  await page.getByRole("button", { name: "清除图片" }).waitFor();
  await page.getByLabel("上传搭档").setInputFiles("public/app-192.png");
  await page.locator(".studioExport:enabled").waitFor();
  assert.ok((await preview()) !== anonymous);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await click("匿名分享");
  assert.ok((await preview()) === anonymous);
  await page.locator(".studioLayout summary").click();
  await click("4 列");
  const tall = await preview();
  assert.ok(tall !== anonymous);
  await click("新曲在前");
  const swapped = await preview();
  assert.ok(swapped !== tall);
  await click("撤销样式");
  assert.ok((await preview()) === tall);
  await click("重做");
  assert.ok((await preview()) === swapped);
  await click("保存本机预设");
  const preset = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("maipulse.b50.style.v1")),
  );
  assert.equal(preset.columns, 4);
  assert.equal(preset.freshFirst, true);
  for (const key of [
    "name",
    "title",
    "background",
    "custom",
    "anonymous",
    "partner",
  ])
    assert.equal(Object.hasOwn(preset, key), false);
  await click("重置样式");
  await click("应用预设");
  assert.ok((await preview()) === swapped);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await click("匿名分享");
  const before = await preview();
  await page.getByRole("slider", { name: "背景缩放" }).press("End");
  assert.ok((await preview()) !== before);
  await click("匿名分享");
  await click("撤销样式");
  assert.ok((await preview()) === swapped);
  await click("重置样式");
  await click("暮樱");
  await page.getByLabel("姓名框").selectOption("胶囊");
  assert.ok((await preview()) === anonymous);
  await click("放大预览");
  await page.locator(".studioLarge canvas").waitFor();
  await page.keyboard.press("Escape");
  const wait = page.waitForEvent("download");
  await click("导出高清 PNG");
  const d = await wait;
  const buf = await readFile(await d.path());
  assert.equal(buf.readUInt32BE(16), 2240);
  assert.equal(buf.readUInt32BE(20), 2370);
  assert.deepEqual(writes, []);
  await page.goto(root + "/#preview?song=1516&kind=dx&diff=5");
  await page.locator(".reportStatus button").waitFor();
  firstReport = false;
  await page.locator(".reportStatus button").click();
  await click("谱面评价");
  const report = await page.locator(".reportBody").innerText();
  assert.match(report, /估算 13.5/);
  assert.match(report, /25.0%/);
  assert.doesNotMatch(report, /偏差|NaN|undefined/);
  await click("难点");
  await click("定位峰值");
  assert.ok(
    await page
      .getByRole("button", { name: "下一区间", exact: true })
      .isDisabled(),
  );
  await click("上一区间");
  assert.equal(await page.locator(".patternRows article").count(), 1);
  await click("下一区间");
  assert.equal(await page.locator(".patternRows article").count(), 2);
  await click("交互 × 2");
  assert.equal(await page.locator(".heatCells button").count(), 4);
  await click("首个区间");
  await click("下一区间");
  assert.match(await page.locator(".patternRows").innerText(), /第 4 小节/);
  await click("清除区间");
  await click("第 1 小节 · 1 处难点");
  assert.equal(await page.locator(".patternRows article").count(), 1);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log(
    "320px B50 preview, local artwork, anonymous export, PNG size and RainCore heatmap passed",
  );
} finally {
  await browser.close();
}
