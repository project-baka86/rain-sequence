import { useProfile } from "./use-profile.mjs";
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
  await useProfile(p);
  p.setDefaultTimeout(12000);
  const root = process.env.APP || "http://localhost:3000";
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://**/*", (r) => r.abort());
  let calls = 0;
  await p.route(/\/api\/songs(?:\.json)?$/, (r) => {
    calls++;
    if (calls === 1)
      return r.fulfill({ status: 503, json: { error: "offline" } });
    if (calls === 2) return r.fulfill({ json: [] });
    if (calls === 4) return r.fulfill({ json: [{}] });
    return r.continue();
  });
  await p.goto(root + "/#scores");
  const retry = p.getByRole("button", { name: "重试加载曲库" });
  await retry.waitFor();
  const search = p.getByLabel("搜索成绩");
  await p.getByRole("button", { name: "最后一页" }).click();
  for (const id of ["１５１６", "11516"]) {
    await search.fill(id);
    await p
      .locator(".scoreRow")
      .filter({ hasText: "Aegleseeker" })
      .first()
      .waitFor();
  }
  await p.getByRole("button", { name: "更多筛选" }).click();
  await p.getByLabel("等级", { exact: true }).selectOption("14");
  await p
    .locator(".scoreRow")
    .filter({ hasText: "Aegleseeker" })
    .first()
    .waitFor();
  await search.fill("Aegleseeker");
  await retry.click();
  await retry.waitFor();
  assert.equal(await search.inputValue(), "Aegleseeker");
  await p.locator("body").press("Control+k");
  const quick = p.getByRole("combobox", { name: "快速搜索" });
  await quick.fill("1516");
  await p.locator("dialog .catalogStatus button").click();
  await p.locator("#results .hit").first().waitFor();
  assert.equal(await quick.inputValue(), "1516");
  await p.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "Aegleseeker");
  assert.equal(await p.getByLabel("等级", { exact: true }).inputValue(), "14");
  await p.goto(root + "/#train");
  await p.reload();
  await retry.waitFor();
  assert.equal(await p.getByText("等待曲库加载…").count(), 0);
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await p.locator(".coachSong").first().waitFor();
  assert.equal(calls, 5);
  assert.deepEqual(errors, []);
  console.log(
    "320px catalog retries, search retention, empty payload and reconnect passed",
  );
} finally {
  await browser.close();
}
