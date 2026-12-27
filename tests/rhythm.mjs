import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 900 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  const root = process.env.APP || "http://localhost:3169";
  let raw =
    "&inote_5=(120){16}" +
    Array.from({ length: 160 }, (_, i) =>
      (i >= 32 && i < 40) || (i >= 64 && i < 96 && i % 2 === 0) || i % 16 === 0
        ? String((i % 8) + 1)
        : "",
    ).join(",") +
    ",E";
  await p.route("https://**/*", (r) =>
    r.request().url().includes("/simai/")
      ? r.fulfill({
          headers: { "access-control-allow-origin": "*" },
          body: raw,
        })
      : r.abort(),
  );
  const go = (path) => p.goto(root + "/#" + path);
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  // Hold the first response until the player aborts it, then serve the fixture on retry.
  await p.route("**/simai/*.txt", () => {}, { times: 1 });
  await go("preview?song=1516&kind=dx&diff=5");
  await p
    .getByText("谱面加载超时", { exact: false })
    .waitFor({ timeout: 25000 });
  await p.locator(".stageEmpty button").click();
  const bar = p.locator(".rhythmBars"),
    slider = bar.locator("input"),
    active = bar.locator("i[aria-current=true]");
  await slider.waitFor();
  const index = async () => Number(await active.getAttribute("data-index"));
  const heights = await bar
    .locator("i")
    .evaluateAll((els) => els.map((e) => parseFloat(e.style.height)));
  console.log(
    "synthetic timeline",
    heights,
    "seconds",
    await slider.getAttribute("max"),
  );
  assert.equal(await index(), 0);
  assert.ok(
    heights[1] < heights[0] &&
      heights[0] < heights[8] &&
      heights[8] < heights[4],
  );
  await button("跳到密度峰值").click();
  assert.equal(await index(), 4);
  assert.match(await p.locator(".rhythmReadout strong").innerText(), /8\.0/);
  const verify = async () => {
    const time = Number(await slider.inputValue()),
      duration = Number(await slider.getAttribute("max"));
    assert.equal(
      await index(),
      Math.min(
        heights.length - 1,
        Math.floor((time * heights.length) / duration),
      ),
    );
    const offset = await bar.evaluate((el) => {
      const r = el.getBoundingClientRect(),
        b = el.querySelector("b").getBoundingClientRect();
      return (b.x + b.width / 2 - r.x) / r.width;
    });
    assert.ok(Math.abs(offset - time / duration) < 0.002);
  };
  await verify();
  await button("播放").click();
  await p.waitForFunction(
    () =>
      Number(
        document.querySelector(".rhythmBars i[aria-current=true]").dataset
          .index,
      ) >= 6,
  );
  await button("暂停").click();
  const paused = await slider.inputValue();
  await p.waitForTimeout(400);
  assert.equal(await slider.inputValue(), paused);
  await verify();
  await slider.click({
    position: { x: (await slider.boundingBox()).width * 0.65, y: 18 },
  });
  assert.ok(Number(await slider.inputValue()) > 11);
  await verify();
  await slider.press("End");
  assert.equal(await index(), heights.length - 1);
  await slider.press("Home");
  assert.equal(await index(), 0);
  await button("跳到密度峰值").click();
  for (const width of [320, 390, 1280]) {
    await p.setViewportSize({ width, height: 960 });
    await p.waitForTimeout(400);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await verify();
    if (process.env.CAPTURE)
      await p.locator(".transport").screenshot({
        path: process.env.CAPTURE + "/rhythm-" + width + ".png",
      });
  }
  await p.locator(".studyPanel summary").click();
  const A = p.getByLabel("对比区间 A"),
    B = p.getByLabel("对比区间 B");
  await A.selectOption("15");
  await B.selectOption("10");
  await button("2 秒").click();
  assert.equal(await A.inputValue(), "14");
  assert.equal(await B.inputValue(), "10");
  await button("10 秒").click();
  await p.getByText("A、B 位于同一区间").waitFor();
  await button("5 秒").click();
  assert.equal(await A.inputValue(), "15");
  assert.equal(await B.inputValue(), "10");
  await button("A 选峰值").click();
  assert.match(await A.locator("option:checked").innerText(), /峰值/);
  assert.equal(await B.inputValue(), "10");
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await button("循环练习 A").click();
  await p.locator(".drills button[aria-pressed=true]").waitFor();
  assert.equal(await button("AB 循环").getAttribute("aria-pressed"), "true");
  await verify();
  console.log(
    "density, peak jump, playback, pause, seek, end, start, 3 widths and AB passed",
  );
  raw =
    "&inote_5=(120){16}" +
    Array.from({ length: 960 }, (_, i) =>
      i % [8, 4, 2, 8, 1, 4, 2, 1, 8, 4, 1, 4][Math.floor(i / 80)] === 0
        ? String((i % 8) + 1)
        : "",
    ).join(",") +
    ",E";
  await p.reload();
  await slider.waitFor();
  assert.equal(await bar.locator("i").count(), 100);
  await slider.click({
    position: { x: (await slider.boundingBox()).width * 0.6, y: 18 },
  });
  for (const width of [1280, 320]) {
    await p.setViewportSize({ width, height: 920 });
    await p.waitForTimeout(350);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert.equal(
      await index(),
      Math.floor(
        (100 * Number(await slider.inputValue())) /
          Number(await slider.getAttribute("max")),
      ),
    );
    if (process.env.CAPTURE)
      await p
        .locator(".transport")
        .screenshot({ path: process.env.CAPTURE + "/long-" + width + ".png" });
  }
  console.log("long synthetic chart, 100 bins, 2 widths passed");
  await p.setViewportSize({ width: 1280, height: 900 });
  await go("settings?show=appearance");
  await p.locator(".dragonTheme").click();
  await p.locator("html[data-accent=dragon]").waitFor();
  await go("best?show=strength");
  await p.locator(".diagnosis").waitFor();
  await p.locator(".diagnosis button").first().click();
  assert.match(await p.locator(".diagnosis a").innerText(), /爆发/);
  await p.reload();
  await p.locator("html[data-accent=dragon] .diagnosis").waitFor();
  console.log("theme persistence and axis evidence passed");
} finally {
  await browser.close();
}
