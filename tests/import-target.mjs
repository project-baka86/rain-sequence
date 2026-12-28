import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 740 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(12000);
  await p.route("https://**/*", (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3169") + "/#scores");
  await p.locator(".scoreRow").first().waitFor();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await btn("上传成绩").click();
  await btn("本地档案").click();
  const example = btn("试用示例文件 →");
  const demo = await example.count();
  const gate = Promise.withResolvers();
  const url = demo ? "**/example.json" : "**/api/import/local";
  await p.route(
    url,
    async (r) => {
      await gate.promise;
      await r.continue();
    },
    { times: 1 },
  );
  const request = p.waitForRequest(url);
  if (demo) await example.click();
  else await p.getByLabel("成绩文件").setInputFiles("public/example.json");
  await request;
  for (const b of [
    btn("AstroDX"),
    demo ? example : btn("导入 AstroDX →"),
    p.getByLabel("成绩文件"),
  ])
    assert.ok(await b.isDisabled());
  gate.resolve();
  await p.locator(".fileInfo").waitFor();
  assert.equal(await btn("本地档案").getAttribute("aria-pressed"), "true");
  assert.match(await p.locator(".fileInfo").innerText(), /example.json/);
  await btn("AstroDX").click();
  assert.equal(await p.locator(".fileInfo").count(), 0);
  assert.equal(await p.getByRole("button", { name: /确认上传/ }).count(), 0);
  await btn("本地档案").click();
  await p
    .getByLabel("成绩文件")
    .setInputFiles({
      name: "cache",
      mimeType: "application/octet-stream",
      buffer: await readFile("public/adx-example.json"),
    });
  await p.locator(".fileInfo").waitFor();
  assert.equal(await btn("AstroDX").getAttribute("aria-pressed"), "true");
  console.log(
    "320px delayed preview, target lock, reset and cache auto-detection passed",
    demo ? "static" : "production",
  );
} finally {
  await browser.close();
}
