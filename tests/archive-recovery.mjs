import { sample } from "./fixture.ts";
import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const root = process.env.APP || "http://localhost:3169";
  const page = await browser.newPage({
    viewport: { width: 320, height: 740 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(12000);
  await page.route("https://**/*", (r) => r.abort());
  const data = sample();
  await useProfile(page);
  await page.goto(root + "/#scores");
  await page.locator(".scoreRow").first().waitFor();
  const pull = (mode = "down") =>
    page.evaluate((mode) => {
      window.scrollTo({ top: 0, behavior: "instant" });
      const send = (type, x, y) => {
        const point = new Touch({
          target: document.body,
          identifier: 1,
          clientX: x,
          clientY: y,
        });
        window.dispatchEvent(
          new TouchEvent(type, {
            touches: type === "touchstart" ? [point] : [],
            changedTouches: [point],
          }),
        );
      };
      send("touchstart", 25, 20);
      if (mode === "cancel") send("touchcancel", 25, 70);
      send("touchend", mode === "side" ? 285 : 25, 180);
    }, mode);
  let refreshes = 0;
  await page.route(
    "**/api/query",
    (r) => {
      refreshes++;
      return r.abort();
    },
    { times: 1 },
  );
  await pull("side");
  await pull("cancel");
  await pull();
  await page.getByText("连接超时或网络不可用，请检查网络。").waitFor();
  assert.equal(refreshes, 1);
  assert.equal(await page.locator(".scoreRow").count(), 15);
  await pull();
  await page.getByText("成绩已刷新").waitFor();
  const remembered = () => page.evaluate(() => localStorage.getItem("archive"));
  let action = "offline";
  await page.route("**/api/query", (r) => {
    const { source } = r.request().postDataJSON();
    if (action === "offline") return r.abort();
    if (action === "missing")
      return r.fulfill({
        status: 404,
        json: { error: "暂无存档，请先上传成绩。" },
      });
    return r.fulfill({
      json: { ...data, source, scores: data.scores.slice(0, 1) },
    });
  });
  const retry = page.getByRole("button", { name: "重新读取档案" });
  for (const source of ["local", "adx"]) {
    action = "offline";
    await page.evaluate((s) => localStorage.setItem("archive", s), source);
    await page.reload();
    await retry.waitFor();
    assert.equal(await remembered(), source);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await retry.click();
    await page.getByText(/档案仍无法读取/).waitFor();
    action = "ready";
    if (source === "adx") await pull();
    else await retry.click();
    await retry.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => document.querySelectorAll(".scoreRow").length === 1,
    );
    assert.equal(await remembered(), source);
    assert.equal(new URL(page.url()).hash, "#scores");
  }
  action = "missing";
  await page.reload();
  await page.locator(".archiveStart").waitFor();
  assert.equal(await remembered(), null);
  assert.equal(await retry.count(), 0);
  console.log(
    "320px local and AstroDX fallback, repeated retry, route retention and missing archive passed",
  );
} finally {
  await browser.close();
}
