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
    hasTouch: true,
    serviceWorkers: "block",
  });
  await useProfile(p);
  const root = process.env.APP || "http://localhost:3158";
  p.setDefaultTimeout(25000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (r) => r.abort());
  const visit = async (path) => p.goto(root + "/#" + path);
  const button = (name) => p.getByRole("button", { name }).first();
  const fit = async () => {
    await p.waitForTimeout(450);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  };
  await visit("lab?show=随机段位");
  await button(/抽取四曲/).click();
  await p.getByLabel("MISS", { exact: true }).fill("20");
  await button("确认本曲判定").click();
  await p.getByText("挑战失败").waitFor();
  await button("撤销上一曲").click();
  await p.getByLabel("MISS", { exact: true }).fill("0");
  for (let i = 0; i < 4; i++) await button("确认本曲判定").click();
  await p.getByText("挑战成功").waitFor();
  await fit();
  await visit("lab?show=版本模拟");
  await button("模拟榜单").click();
  await p.locator(".seasonBox .labSong").first().waitFor();
  await fit();
  await p.locator(".seasonBox input").uncheck();
  await button("换代风险").click();
  await fit();
  await visit("settings?show=appearance");
  await button("随时间变色").click();
  await fit();
  await visit("settings?show=account");
  await p.getByText("配置备份与跨设备恢复").click();
  await p.getByLabel(/变更前自动备份/).check();
  await p
    .getByRole("button", { name: /恢复 ·/ })
    .first()
    .waitFor();
  await fit();
  console.log("320px course, rollover, dynamic accent and backup passed");
} finally {
  await browser.close();
}
