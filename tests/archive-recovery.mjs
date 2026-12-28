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
  const data = await (await page.request.get(root + "/api/demo")).json();
  await page.goto(root + "/#scores");
  await page.locator(".scoreRow").first().waitFor();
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
    await retry.click();
    await retry.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => document.querySelectorAll(".scoreRow").length === 1,
    );
    assert.equal(await remembered(), source);
    assert.equal(new URL(page.url()).hash, "#scores");
  }
  action = "missing";
  await page.reload();
  await page.locator(".scoreRow").first().waitFor();
  assert.equal(await remembered(), null);
  assert.equal(await retry.count(), 0);
  console.log(
    "320px local and AstroDX fallback, repeated retry, route retention and missing archive passed",
  );
} finally {
  await browser.close();
}
