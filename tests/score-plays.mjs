import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 760 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(12000);
  await p.route("https://**/*", (r) => r.abort());
  await p.route("**/api/demo", async (r) => {
    const response = await r.fetch();
    const data = await response.json();
    data.scores = data.scores
      .slice(0, 4)
      .map((s, i) => ({ ...s, playCount: [undefined, 20, 0, 5][i] }));
    await r.fulfill({ response, json: data });
  });
  await p.goto((process.env.APP || "http://localhost:3169") + "/#scores");
  const label = (name) => p.getByLabel(name, { exact: true });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const counts = () => p.locator(".scorePlays").allTextContents();
  await label("排序").selectOption("次数升序");
  assert.deepEqual(await counts(), [
    "游玩 0 次",
    "游玩 5 次",
    "游玩 20 次",
    "次数未提供",
  ]);
  await label("排序").selectOption("次数降序");
  assert.deepEqual(await counts(), [
    "游玩 20 次",
    "游玩 5 次",
    "游玩 0 次",
    "次数未提供",
  ]);
  await click("更多筛选");
  await label("游玩次数上限").fill("0");
  assert.deepEqual(await counts(), ["游玩 0 次"]);
  await label("游玩次数上限").fill("20");
  await label("游玩次数下限").fill("5");
  assert.deepEqual(await counts(), ["游玩 20 次", "游玩 5 次"]);
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await click("全部重置");
  assert.equal(await p.locator(".scoreRow").count(), 4);
  assert.deepEqual(await counts(), []);
  console.log("320px play count sort, unknowns, zero, range and reset passed");
} finally {
  await browser.close();
}
