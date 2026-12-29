import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 852 },
    isMobile: true,
    deviceScaleFactor: 2,
    serviceWorkers: "block",
  });
  await useProfile(p);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route(/\/(ratings|jackets)\//, (r) => r.abort());
  await p.goto((process.env.APP || "http://localhost:3000") + "/#scores", {
    waitUntil: "domcontentloaded",
  });
  await p.getByLabel("按评级筛选").selectOption("SSS+");
  const first = p.locator(".scoreRow").first();
  await first.locator('.cover img[src*="/assets/"]').waitFor();
  await first
    .locator(".cover img, .awardImage, .resultIcon")
    .evaluateAll((els) => Promise.all(els.map((e) => e.decode())));
  assert.equal(await first.locator('img[src*="/assets/"]').count(), 3);
  await p.waitForTimeout(500);
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + "/maiPulse-mobile.png" });
  for (const fallback of [false, true]) {
    if (fallback) {
      await p
        .locator(".scoreRow img.resultIcon,.scoreRow img.awardImage")
        .evaluateAll((els) =>
          els.forEach((el) => el.dispatchEvent(new Event("error"))),
        );
      await first.locator(".gradeBox .iconFallback").waitFor();
    }
    for (const width of [320, 360, 375, 390, 414, 460, 670, 671, 768, 1280]) {
      await p.setViewportSize({ width, height: 852 });
      const errors = await p.locator(".scoreRow").evaluateAll((rows) =>
        rows.flatMap((row) => {
          const box = (s) => row.querySelector(s).getBoundingClientRect();
          const grade = box(".gradeBox"),
            ra = box(".rating"),
            track = box(".track"),
            ach = box(".ach");
          return grade.right > ra.left + 0.1 ||
            track.right > ach.left + 0.1 ||
            grade.left < track.right - 0.1 ||
            ra.right > row.getBoundingClientRect().right + 1
            ? [
                {
                  name: row.innerText,
                  grade: grade.right,
                  ra: ra.left,
                  track: track.right,
                  ach: ach.left,
                },
              ]
            : [];
        }),
      );
      assert.deepEqual(
        errors.slice(0, 1),
        [],
        width + "px fallback=" + fallback,
      );
    }
  }
  console.log(
    "No overlapping grade, rating or achievement at 10 widths, including image failure",
  );
} finally {
  await browser.close();
}
