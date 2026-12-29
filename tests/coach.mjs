import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 930 },
    serviceWorkers: "block",
  });
  await useProfile(p);
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3199") + "/#train");
  await p.locator(".coachSong").first().waitFor();
  assert.equal(await p.locator(".coachSong").count(), 6);
  for (const width of [1280, 390, 320]) {
    await p.setViewportSize({ width, height: 930 });
    await p.waitForTimeout(500);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (process.env.CAPTURE)
      await p.screenshot({
        path: process.env.CAPTURE + "/train-" + width + ".png",
      });
  }
  await p.locator(".coachBars button").first().click();
  await p.getByText("爆发强化训练").waitFor();
  await p.locator(".coachStart button").click();
  await p.locator(".coachActions button").first().click();
  await p.reload();
  await p.getByText("已练习", { exact: true }).waitFor();
  await p.getByText("爆发强化训练").waitFor();
  p.once("dialog", (d) => d.accept());
  await p.getByText("换一组").click();
  await p.getByText("开始训练", { exact: true }).waitFor();
  await p.getByText("自定目标").click();
  const draft = p.getByLabel("目标 Rating");
  await draft.fill("99999");
  await p.getByText("生成曲单").click();
  await p
    .getByText(/还差 .* RA/)
    .first()
    .waitFor();
  await p.getByText("自定目标").click();
  await p.getByRole("button", { name: "+30", exact: true }).click();
  await p.getByText("生成曲单").click();
  await p.getByText(/预计可达成/).waitFor();
  await p.locator(".coachStart button").click();
  await p.locator(".coachActions button").first().click();
  await p.reload();
  await p.locator(".coachSummary").waitFor();
  assert.match(await p.locator(".coachSummary").innerText(), /已练 1/);
  await p.locator(".stallPanel summary").click();
  await p.locator(".stallLine").first().waitFor();
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  if (process.env.CAPTURE)
    await p
      .locator(".coachReview:has(.coachSummary)")
      .screenshot({ path: process.env.CAPTURE + "/review.png" });
  p.once("dialog", (d) => d.accept());
  await p.getByText("保存复盘并结束").click();
  await p.reload();
  await p.locator(".reviewArchive summary").first().click();
  await p.locator(".reviewArchive details summary").click();
  assert.match(await p.locator(".reviewArchive").innerText(), /冲刺/);
  await p.locator(".coachSong").first().click();
  await p.locator("dialog[open]").first().waitFor();
  console.log(
    "coach three widths, direction, completion, restore, shuffle, inspect passed",
  );
} finally {
  await browser.close();
}
