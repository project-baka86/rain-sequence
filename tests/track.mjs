import { useProfile } from "./use-profile.mjs";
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
  await useProfile(p);
  p.setDefaultTimeout(9000);
  await p.route("https://**/*", (r) => r.abort());
  let attempts = 0;
  await p.route("**/api/track/**", async (r) => {
    const source =
      new URL(r.request().url()).searchParams.get("source") || "local";
    if (source === "adx" && ++attempts === 1)
      return r.fulfill({ status: 503, json: { error: "上游暂不可用" } });
    const time = "2026-02-16T05:00:00Z";
    return r.fulfill({
      json: [
        {
          at: time,
          source,
          time,
          timeSource: source === "adx" ? "last" : "upload",
          achievement: source === "adx" ? 97 : 100,
        },
      ],
    });
  });
  await p.goto((process.env.APP || "http://localhost:3000") + "/#scores");
  await p.locator(".scoreRow").first().click();
  await p.getByText("单曲历史与跨服对比", { exact: true }).click();
  const log = p.locator("details").filter({ hasText: "单曲历史与跨服对比" });
  await log.getByText(/本站上传 .*上传时间/).waitFor();
  await p.getByLabel("历史来源").selectOption("adx");
  await log.getByRole("button", { name: "重试" }).click();
  await log.getByText(/本站上传 .*最后游玩时间/).waitFor();
  assert.match(await log.innerText(), /97\.0000%/);
  assert.doesNotMatch(await log.innerText(), /100\.0000%/);
  assert(await log.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  console.log("320px per-source history, timestamp and retry passed");
} finally {
  await browser.close();
}
