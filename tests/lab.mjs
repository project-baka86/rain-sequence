import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const base = process.env.APP || "http://localhost:3135";
  const p = await browser.newPage({ viewport: { width: 390, height: 850 } });
  await useProfile(p);
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://**/*", (route) => route.abort());
  await p.goto(base + "/#lab");
  await p.locator(".labDeck").waitFor();
  const home = p.getByRole("button", { name: "Quartz 首页" });
  await home.getByAltText("Quartz").evaluate((img) => img.decode());
  assert.equal(
    await home.locator("img:first-child").evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    }),
    16,
  );
  await home.click();
  await p.locator(".idPlate").first().waitFor();
  await p.goto(base + "/#lab");
  await p.locator(".labDeck").waitFor();
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const check = async (label) => {
    await p.waitForTimeout(420);
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert.ok(overflow <= 1, label + " overflow " + overflow);
  };
  for (const width of [320, 390, 768, 821, 914, 1025, 1180, 1280, 1440]) {
    await p.setViewportSize({ width, height: 860 });
    await check(String(width));
    const overlaps = await p.evaluate(() => {
      const els = [
        ...document.querySelectorAll(
          "header .logo,header nav button,header .tools",
        ),
      ].map((x) => x.getBoundingClientRect());
      return els.some((x, i) =>
        els
          .slice(i + 1)
          .some(
            (y) => x.right > y.left + 1 && x.top < y.bottom && x.bottom > y.top,
          ),
      );
    });
    assert.ok(!overlaps, "nav overlap " + width);
    if (process.env.CAPTURE && [390, 1280].includes(width))
      await p.screenshot({ path: "/workspace/lab-" + width + ".png" });
  }
  await p.setViewportSize({ width: 360, height: 800 });
  for (const [q, sel] of [
    ["紫14+", ".labFind .labOpen"],
    ["查别名 47", ".aliasPanel .aliasIdentity"],
    ["读谱练习", ".focusEntry"],
    ["舞萌生涯", ".career"],
    ["换代风险", ".seasonHero"],
    ["随机段位", ".courseStart"],
    ["pc50", ".countBoard"],
    ["pca50", ".countBoard"],
    ["随个DX14", ".labSong"],
    ["分数线 14.5", ".labNotes"],
    ["猜曲绘", ".quizOptions"],
    ["猜歌", ".quizClues"],
    ["历代定数", 'svg[aria-label="定数轨迹"]'],
    ["紫14+b50", ".labRank"],
    ["我要在14上加30分", 'input[aria-label="目标 Rating"]'],
    ["今日舞萌", ".labSong"],
    ["锁血b50", ".labRank"],
    ["理想b50", ".labRank"],
    ["周报", "dialog"],
  ]) {
    const input = p.getByLabel("实验室指令");
    await input.fill(q);
    await input.press("Enter");
    await p.waitForFunction(
      (q) => new URLSearchParams(location.hash.split("?")[1]).get("show") === q,
      q,
    );
    await p.locator(sel).first().waitFor();
    await check(q);
    console.log("OK", q);
  }
  await button("关闭").click();
  for (const [q, goal] of [
    ["14+fc完成表", "FC"],
    ["舞霸进度", "霸"],
  ]) {
    await p.goto(base + "/#lab");
    const box = p.getByLabel("实验室指令");
    await box.fill(q);
    await box.press("Enter");
    assert.equal(await p.getByLabel("完成目标").inputValue(), goal);
    await check(q);
  }
  await p.goto(base + "/#best?show=planner");
  await button("规划路线").click();
  await button("固定路线到首页").click();
  await button("已固定到首页").waitFor();
  await p.goto(base + "/#overview");
  await button("解除固定").click();
  await p.locator(".routeSong").first().click();
  await p.locator("dialog .sheetFacts summary").click();
  await check("facts");
  console.log("OK pinned route + details");
} finally {
  await browser.close();
}
