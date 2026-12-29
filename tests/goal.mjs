import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 840 },
    serviceWorkers: "block",
  });
  await useProfile(p);
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (r) => r.abort());
  const root = process.env.APP || "http://localhost:3108";
  const button = (name) => p.getByRole("button", { name, exact: true });
  const fit = async () => {
    await p.waitForTimeout(420);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  };
  await p.goto(root + "/#lab?show=" + encodeURIComponent("14+定数表"));
  await p.locator(".goalBand").first().waitFor();
  await button("连击染色").click();
  await fit();
  await p.goto(root + "/#best?show=" + encodeURIComponent("plates:舞:霸"));
  await p.locator(".goalRoute").first().waitFor();
  await p.getByLabel("攻略顺序").selectOption("补空白");
  await button("同步染色").click();
  await fit();
  await button("攻略清单").click();
  await p.getByLabel("隐藏已完成").check();
  const heart = p.locator(".goalList button[aria-pressed]").first();
  await heart.click();
  assert.equal(await heart.getAttribute("aria-pressed"), "true");
  await fit();
  console.log("320px goal colors, strategy, practice and plate filters passed");
} finally {
  await browser.close();
}
