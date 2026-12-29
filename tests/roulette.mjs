import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 760 },
    serviceWorkers: "block",
  });
  await useProfile(page);
  page.setDefaultTimeout(12000);
  await page.route("https://**/*", (r) => r.abort());
  await page.goto((process.env.APP || "http://localhost:3169") + "/#lab");
  const input = page.getByLabel("实验室指令");
  const run = async (q) => {
    await input.fill(q);
    await input.press("Enter");
  };
  const songs = page.locator(".labSong");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await run("四曲挑战 ＤＸ 紫１４＋");
  await songs.nth(3).waitFor();
  assert.equal(await page.getByLabel("选曲难度").inputValue(), "3");
  for (const text of await songs.locator("small").allInnerTexts())
    assert.match(text, /DX · Master 14\+/);
  const titles = () => songs.locator("b").allTextContents();
  for (let i = 0; i < 3; i++) {
    const before = await titles();
    await button("重新抽取").click();
    assert.equal(new Set([...before, ...(await titles())]).size, 8);
  }
  await run("来个标准绿99");
  await page.getByText(/可选曲目不足/).waitFor();
  assert.equal(await page.getByLabel("选曲等级").inputValue(), "99");
  assert.equal(await page.getByLabel("选曲类型").inputValue(), "standard");
  assert.equal(await page.getByLabel("选曲难度").inputValue(), "0");
  assert.ok(await button("重新抽取").isDisabled());
  await button("清空条件").click();
  await songs.first().waitFor();
  assert.equal(await songs.count(), 1);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  console.log("320px roulette commands, unavailable level and reset passed");
} finally {
  await browser.close();
}
