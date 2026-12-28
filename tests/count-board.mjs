import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 780 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(12000);
  await p.route("https://**/*", (r) => r.abort());
  await p.route("**/api/demo", async (r) => {
    const response = await r.fetch(),
      data = await response.json();
    const song = data.scores.find((s) => s.id === 1516);
    data.scores = [
      song,
      ...data.scores.filter((s) => s.id !== 1516 && s.id < 100000),
    ]
      .slice(0, 130)
      .map((s, i) => ({ ...s, isNew: i >= 110, playCount: 130 - i }));
    await r.fulfill({ response, json: data });
  });
  await p.goto(
    (process.env.APP || "http://localhost:3169") + "/#lab?show=pc50",
  );
  const rows = p.locator(".countEntry");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await rows.first().waitFor();
  assert.equal(await rows.count(), 50);
  await click("查看更多旧曲（剩余 75）");
  assert.equal(await rows.count(), 100);
  await click("查看更多新曲（剩余 5）");
  assert.equal(await rows.count(), 105);
  await click("查看更多旧曲（剩余 25）");
  assert.equal(await rows.count(), 130);
  assert.equal(await rows.nth(109).locator("b").first().innerText(), "110");
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await click("PCA50 · 全谱");
  assert.equal(await rows.count(), 50);
  await click("查看更多谱面（剩余 80）");
  assert.equal(await rows.count(), 100);
  const search = p.getByLabel("游玩榜曲目检索");
  await search.fill("１１５１６");
  assert.match(await rows.first().innerText(), /Aegleseeker/);
  assert.equal(await rows.count(), 1);
  await search.fill("");
  assert.equal(await rows.count(), 50);
  await click("按曲目");
  await p.locator(".countMore").click();
  assert.ok((await rows.count()) > 50);
  await click("近期可见记录");
  assert.ok((await rows.count()) <= 10);
  console.log("320px PC50, PCA50, song groups, DX ID and recent reset passed");
} finally {
  await browser.close();
}
