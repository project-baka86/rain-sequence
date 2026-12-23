import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.route("https://raincore1115.github.io/**", (r) =>
    r.fulfill({
      body: r.request().url().includes("/simai/")
        ? "&inote_5=(120){4}1,2,3,4,5,6,7,8,1,2,3,4,5h[1:1],E"
        : "{}",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const label = (name) => p.getByLabel(name, { exact: true });
  const shot = async (name) => {
    await p.waitForTimeout(520);
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  };
  await p.goto((process.env.APP || "http://localhost:3000") + "/#settings");
  await click("外观与动效");
  await click("鸢尾紫");
  await shot("maiPulse-settings");
  await click("跟随系统");
  await p.emulateMedia({ colorScheme: "dark" });
  await p.locator("html[data-theme=dark]").waitFor();
  await click("浅色");
  await click("个人资料");
  await p.getByPlaceholder("Mizuki").fill("RainCore");
  await p.getByRole("switch", { name: "隐藏好友码" }).click();
  await click("成绩显示");
  await label("达成率小数位").selectOption("2");
  await label("默认排序").selectOption("Rating");
  await p.getByRole("switch", { name: "使用游戏成绩图标" }).click();
  await click("谱面播放器");
  await label("默认播放速度").selectOption("0.75");
  await label("默认镜像").selectOption("horizontal");
  await p.reload();
  await label("默认镜像").waitFor();
  assert.equal(await label("默认镜像").inputValue(), "horizontal");
  await click("返回总览");
  await p.locator(".nameRail").getByText("RainCore").waitFor();
  assert.equal(await p.locator(".plateCode").count(), 0);
  await click("成绩查询");
  await label("排序").waitFor();
  assert.equal(await label("排序").inputValue(), "Rating");
  await p.locator(".gradeBox .iconFallback").first().waitFor();
  assert.match(
    await p.locator(".listPage .ach").first().innerText(),
    /\.\d\d%$/,
  );
  await click("谱面预览");
  await label("镜像").waitFor();
  assert.equal(await label("镜像").inputValue(), "horizontal");
  assert.equal(await label("播放速度").inputValue(), "0.75");
  await p.setViewportSize({ width: 390, height: 850 });
  await click("偏好设置");
  await label("搜索设置").waitFor();
  await shot("maiPulse-settings-mobile");
  await label("搜索设置").fill("镜像");
  await click("谱面播放器");
  await shot("maiPulse-settings-player");
  await click("返回设置");
  for (const section of [
    "账号与数据",
    "个人资料",
    "成绩显示",
    "外观与动效",
    "缓存与应用",
  ]) {
    await click(section);
    await p.locator("h2").filter({ hasText: section }).waitFor();
    assert(
      await p.evaluate(() => document.body.scrollWidth <= innerWidth),
      section,
    );
    await click("返回设置");
  }
  console.log(
    "Settings persistence, display, navigation and playback defaults passed",
  );
} finally {
  await browser.close();
}
