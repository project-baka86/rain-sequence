import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({
    viewport: { width: 320, height: 800 },
    serviceWorkers: "block",
  });
  await useProfile(p);
  p.setDefaultTimeout(8000);
  await p.route("https://**/*", (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3000") + "/#scores");
  await p.getByLabel("按评级筛选").selectOption("SSS+");
  const btn = p.getByRole("button", { name: /导出全部筛选结果/ });
  const count = Number((await btn.getAttribute("aria-label")).match(/\d+/)[0]);
  assert(count > 15);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    btn.click(),
  ]);
  const csv = await readFile(await download.path(), "utf8");
  const lines = csv.trim().split("\r\n").slice(1);
  assert.equal(lines.length, count);
  assert(lines.every((line) => line.includes('"SSS+"')));
  await p.locator(".moreToggle").click();
  const dates = p.locator(".refinePanel input[type=date]");
  await dates.first().fill("2099-01-02");
  await dates.last().fill("2099-01-01");
  await p.getByText("截止日期不能早于起始日期").waitFor();
  assert(await btn.isDisabled());
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.locator(".clearAll").click();
  assert(await btn.isEnabled());
  await p.getByLabel("时间来源", { exact: true }).selectOption("upload");
  assert(await btn.isDisabled());
  await p.locator(".clearAll").click();
  await p.getByLabel("搜索成绩").fill("noresultsquartzxyz98765");
  await p.locator(".scoreExport button:disabled").waitFor();
  console.log("CSV mobile filter and empty result passed", count);
} finally {
  await b.close();
}
