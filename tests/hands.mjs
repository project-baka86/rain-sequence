import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 820 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (r) =>
    r.request().url().includes("/simai/")
      ? r.fulfill({
          headers: { "access-control-allow-origin": "*" },
          body: "&inote_5=(120){4}1/2,3,4,5,6,7,8,1,2,3,4,5h[1:1],E",
        })
      : r.abort(),
  );
  await p.goto(
    (process.env.APP || "http://localhost:3000") +
      "/#preview?song=1516&kind=dx&diff=5",
  );
  const open = () => p.locator(".handNotes summary").click();
  const row = p.locator(".handNote");
  const hand = (i, h) =>
    row.nth(i).getByRole("button", { name: new RegExp(h + "手$") });
  await open();
  assert.equal(await row.count(), 10);
  await hand(0, "左").click();
  await hand(1, "右").click();
  await p.reload();
  await open();
  await p.getByRole("button", { name: "只看已标" }).click();
  assert.equal(await row.count(), 2);
  assert.equal(await hand(0, "左").getAttribute("aria-pressed"), "true");
  assert.equal(await hand(1, "右").getAttribute("aria-pressed"), "true");
  await hand(0, "右").click();
  await hand(1, "右").click();
  assert.equal(await row.count(), 1);
  assert.equal(await hand(0, "右").getAttribute("aria-pressed"), "true");
  await p.getByRole("button", { name: "全部音符", exact: true }).click();
  await p.locator(".handPager select").selectOption("1");
  assert.equal(await row.count(), 3);
  assert(
    await p
      .locator(".handNotes")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await row.first().locator("button").first().click();
  await p.locator(".drills button[aria-pressed=true]").waitFor();
  assert.equal(await p.locator(".scrub input").inputValue(), "2.5");
  console.log(
    "320px hand edits, chord persistence, paging and timed loop passed",
  );
} finally {
  await browser.close();
}
