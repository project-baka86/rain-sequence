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
    "&inote_5=(120){4}1,2,3,4,(180)5,6,7,8,1,2,3,4,5,6,7,8,1,2,3,4,(120)1,2,3,4,E";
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
  const tempo = p.locator(".tempoLabel"),
    slow = p.locator(".peakMode"),
    cursor = p.locator(".rhythmBars input"),
    rate = p.getByLabel("播放速度", { exact: true });
  await p.locator(".tempoCurve").waitFor();
  assert.equal(await tempo.innerText(), "BPM 120");
  await tempo.click();
  assert.equal(await p.locator(".tempoCurve").count(), 0);
  await tempo.click();
  await p.getByRole("button", { name: "前进五秒", exact: true }).click();
  assert.equal(await tempo.innerText(), "BPM 180");
  const initial = await cursor.inputValue();
  await rate.selectOption("1.25");
  await slow.click();
  assert.equal(await rate.inputValue(), "0.75");
  await p.locator(".loopBand").waitFor();
  assert.equal(await slow.getAttribute("aria-pressed"), "true");
  await slow.click();
  assert.equal(await rate.inputValue(), "1.25");
  assert.equal(await cursor.inputValue(), initial);
  assert.equal(await p.locator(".loopBand").count(), 0);
  assert.equal(
    await p.getByRole("button", { name: "播放", exact: true }).count(),
    1,
  );
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("回到开头");
  assert.equal(await cursor.inputValue(), "0");
  for (const width of [320, 390, 768, 820, 821, 1280]) {
    await p.setViewportSize({ width, height: 840 });
    const deck = p.locator(".deckRow");
    assert.ok(
      await deck.evaluate((el) => {
        const boxes = [...el.children].map((node) =>
          node.getBoundingClientRect(),
        );
        return (
          el.scrollWidth <= el.clientWidth + 1 &&
          boxes.every(
            (box, i) =>
              box.width > 0 &&
              box.left >= 0 &&
              box.right <= innerWidth + 1 &&
              (innerWidth > 820 ||
                i === 0 ||
                i === 6 ||
                (box.height >= 44 && box.width >= 40)) &&
              boxes
                .slice(i + 1)
                .every(
                  (other) =>
                    box.right <= other.left ||
                    other.right <= box.left ||
                    box.bottom <= other.top ||
                    other.bottom <= box.top,
                ),
          )
        );
      }),
      "transport at " + width,
    );
  }
  await p.setViewportSize({ width: 320, height: 840 });
  const panel = p.locator(".drills details");
  if (!(await panel.evaluate((el) => el.open)))
    await panel.locator("summary").click();
  assert.ok(await p.locator(".toTop").isHidden());
  const target = p.getByLabel("目标小节");
  const position = p.locator(".drillMeasures span");
  assert.equal(await position.innerText(), "1 / 7");
  await click("下一小节");
  assert.equal(await cursor.inputValue(), "2");
  await click("下一小节");
  assert.ok(Math.abs(Number(await cursor.inputValue()) - 10 / 3) < 0.01);
  await click("上一小节");
  assert.equal(await cursor.inputValue(), "2");
  await target.fill("8");
  await target.press("Enter");
  await p.getByText(/请输入 1 到 7/).waitFor();
  assert.equal(await cursor.inputValue(), "2");
  await target.fill("7");
  await target.press("Enter");
  assert.equal(await position.innerText(), "7 / 7");
  assert.ok(await p.getByRole("button", { name: "下一小节" }).isDisabled());
  assert.ok(+(await cursor.inputValue()) < +(await cursor.getAttribute("max")));
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth));
  console.log(
    "320px BPM change, toggle, peak slow loop and restoration passed",
  );
} finally {
  await browser.close();
}
