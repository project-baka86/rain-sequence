import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 900 },
    serviceWorkers: "block",
  });
  await useProfile(p, "adx");
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3198") + "/#train");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const upload = async (value) => {
    const json = {
      scores: [{ id: 1516, type: "dx", level_index: 3, achievements: value }],
    };
    await p.locator("input[type=file]").setInputFiles({
      name: "training.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(json)),
    });
    await click("确认上传 1 条");
    await p.locator("dialog[open]").waitFor({ state: "detached" });
  };
  await p.locator(".coachSong").first().waitFor();
  await click("上传成绩");
  await click("本地档案");
  await upload(99.9);
  await p.locator(".coachSong").filter({ hasText: "Aegleseeker" }).waitFor();
  await p.waitForFunction(
    () => document.querySelectorAll(".coachSong").length === 1,
  );
  await p.locator(".coachStart button").click();
  await click("更新成绩");
  await upload(100.5);
  await p.getByText(/已练 1\/1 · 提升 1 · 达标 1/).waitFor();
  assert.match(await p.locator(".reviewRows").innerText(), /0\.6000/);
  assert.match(
    await p.locator(".reviewRows small").innerText(),
    /DX · Master · 已达标/,
  );
  await click("查看复盘");
  assert.ok(
    await p
      .locator(".coachSummary")
      .evaluate((el) => el === document.activeElement),
  );
  await p.locator(".servers .trigger").click();
  await p
    .locator(".servers .options button")
    .filter({ hasText: "AstroDX" })
    .click();
  await p.waitForFunction(
    () => document.querySelectorAll(".coachSong").length === 6,
  );
  assert.equal(await p.locator(".coachSummary").count(), 0);
  await p.locator(".servers .trigger").click();
  await p
    .locator(".servers .options button")
    .filter({ hasText: "本地档案" })
    .click();
  await p.getByText(/已练 1\/1 · 提升 1 · 达标 1/).waitFor();
  assert.equal(new URL(p.url()).hash, "#train");
  console.log("two imported scores, recap and archive isolation passed");
} finally {
  await browser.close();
}
