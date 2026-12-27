import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 840 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  const raw =
    "&inote_4=(120){4}1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8,E\n&inote_5=(120){4}6,7,8,1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8,1,2,3,4,5,E";
  await p.route("https://**/*", (r) =>
    r.request().url().includes("/simai/")
      ? r.fulfill({
          headers: { "access-control-allow-origin": "*" },
          body: raw,
        })
      : r.abort(),
  );
  await p.goto(
    (process.env.APP || "http://localhost:3000") +
      "/#preview?song=1516&kind=dx&diff=5",
  );
  const select = p.getByLabel("对照难度"),
    canvases = p.locator(".disc canvas"),
    cursor = p.getByLabel("播放进度", { exact: true });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await select.selectOption("4");
  await p.getByLabel("对照谱面预览").waitFor();
  assert.equal(await p.locator(".disc audio").count(), 1);
  assert.deepEqual(
    await canvases.evaluateAll((nodes) => nodes.map((c) => c.dataset.diff)),
    ["5", "4"],
  );
  const frames = () =>
    canvases.evaluateAll((nodes) => nodes.map((c) => c.toDataURL()));
  await p.waitForTimeout(400);
  const initial = await frames();
  assert.notEqual(initial[0], initial[1]);
  await click("前进五秒");
  await p.waitForFunction(
    () => +document.querySelector(".scrub input").value === 5,
  );
  const advanced = await frames();
  assert.ok(initial.every((img, i) => img !== advanced[i]));
  await click("播放");
  await p.waitForFunction(
    () => +document.querySelector(".scrub input").value > 5.4,
  );
  await click("暂停");
  const paused = await frames();
  assert.ok(advanced.every((img, i) => img !== paused[i]));
  const at = await cursor.inputValue();
  for (const width of [320, 1280]) {
    await p.setViewportSize({ width, height: 860 });
    await p.waitForTimeout(360);
    if (process.env.CAPTURE)
      await p
        .locator(".stage")
        .screenshot({ path: process.env.CAPTURE + "/duo-" + width + ".png" });
    const [a, b] = await canvases.evaluateAll((nodes) =>
      nodes.map((c) => c.getBoundingClientRect().toJSON()),
    );
    assert.ok(a.width > 100 && a.right <= b.left + 1 && b.right <= width + 1);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  await select.selectOption("3");
  await p.locator(".duoPicker [role=alert]").waitFor();
  assert.equal(await canvases.count(), 1);
  await select.selectOption("0");
  assert.equal(await cursor.inputValue(), at);
  assert.equal(await p.locator(".duoPicker [role=alert]").count(), 0);
  console.log(
    "Dual difficulty: sync, playback, 320/1280 layouts, missing chart and state retention passed",
  );
} finally {
  await browser.close();
}
