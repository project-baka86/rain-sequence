import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const base = process.env.APP || "http://localhost:3000";
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage();
  await useProfile(p);
  p.on("pageerror", (e) => {
    console.log(e);
    process.exitCode = 1;
  });
  p.setDefaultTimeout(15000);
  if (!process.env.LIVE_CHART)
    await p.route("https://assets2.lxns.net/**", (r) => r.abort());
  // Exercise our integration independently of the third-party player's uptime.
  if (!process.env.LIVE_CHART)
    await p.route("https://raincore1115.github.io/**", (r) =>
      r.fulfill({
        body: r.request().url().includes("/simai/")
          ? "&inote_5=(120){4}1,2,3,4,5,6,7,8,1,2,3,4,5h[1:1],E"
          : "{}",
        headers: { "access-control-allow-origin": "*" },
        status: 200,
      }),
    );
  await p.goto(base);
  const click = async (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const close = async () => {
    await click("关闭");
    await p.locator("dialog").waitFor({ state: "detached" });
  };
  const wait = async (selector) => p.locator(selector).first().waitFor();
  const frame = p.locator(".deckLinks a[href*='song=']");
  await wait(".player img");
  await p.locator(".player img").evaluate((i) => i.decode());
  assert.ok(
    await p
      .locator(".player img")
      .evaluate((i) => i.src.endsWith("/dragon.webp") && i.naturalWidth > 0),
  );
  const showcase = await p
    .getByRole("button", { name: "切换档案" })
    .isVisible();
  await p
    .locator(".scoreRow .resultIcon")
    .first()
    .evaluate((el) => el.decode());
  assert.equal(
    await p.locator(".scoreRow .resultIcon").first().getAttribute("alt"),
    "SSS+",
  );
  await p
    .locator(".scoreRow .awardImage")
    .first()
    .evaluate((el) => el.decode());
  await p.locator(".scoreRow").first().click();
  await wait("dialog .playLink");
  assert.equal(
    await p.locator("dialog .playLink").getAttribute("href"),
    "#preview?song=1516&kind=dx&diff=5",
  );
  if (process.env.LIVE_CHART) await wait(".breakdown");
  await p.locator("dialog .playLink").click();
  await frame.waitFor();
  assert.match(await frame.getAttribute("href"), /song=1516&kind=dx&diff=5$/);
  assert.equal(await p.locator("dialog").count(), 0);
  await p.locator(".disc canvas").waitFor({ timeout: 20000 });
  await p.getByLabel("镜像").selectOption("horizontal");
  await click("统计信息");
  await click("打击特效");
  await click("统计信息");
  await click("前进五秒");
  await p.getByLabel("播放速度").selectOption("1.25");
  await click("播放");
  await p.waitForFunction(
    () => Number(document.querySelector(".scrub input")?.value) > 5.1,
    null,
    { timeout: 18000 },
  );
  await click("暂停");
  await click("回到开头");
  assert.equal(await p.locator(".scrub input").inputValue(), "0");
  await p.locator(".drills summary").click();
  await click("+1 帧");
  assert.ok(Number(await p.locator(".scrub input").inputValue()) > 0);
  await click("循环最密段");
  assert.equal(
    await p
      .getByRole("button", { name: "AB 循环" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await click("AB 循环");
  await p.locator(".drills summary").click();
  console.log("Chart timing, playback and controls OK");
  await click("大屏模式");
  await wait(".theater");
  await click("退出大屏");
  await click("切换曲目");
  await p.getByRole("combobox", { name: "快速搜索" }).fill("MarbleBlue");
  await p.keyboard.press("Enter");
  await wait('.deckLinks a[href*="song=1687&"]');
  await click("成绩总览");
  await wait(".scoreRow");
  await p.keyboard.press("/");
  await p.getByRole("combobox", { name: "快速搜索" }).fill("11516");
  await p.keyboard.press("Enter");
  await wait("dialog .detailTop");
  assert.match(await p.locator("dialog h2").last().innerText(), /Aegleseeker/);
  await close();
  await p.locator(".graph").press("Home");
  assert.equal(await p.locator(".graph").getAttribute("aria-valuenow"), "1");
  await p.locator(".legend button").first().click();
  await wait(".listPage");
  assert.equal(await p.getByLabel("按评级筛选").inputValue(), "SSS+");
  await click("成绩总览");
  await click("查看全部");
  await wait(".listPage");
  await click("Best 50");
  await wait(".bestItem");
  assert.equal(await p.locator(".bestItem").count(), 35);
  await click("新曲 B15");
  await p.locator(".bestItem").nth(15).waitFor({ state: "detached" });
  assert.equal(await p.locator(".bestItem").count(), 15);
  await click("列表视图");
  await wait(".scoreRow");
  assert.equal(await p.locator(".scoreRow").count(), 15);
  await click("曲目库");
  await p.getByLabel("搜索曲库").fill("快乐合成器");
  await p.getByLabel("谱面类型").selectOption("standard");
  await p.getByLabel("等级", { exact: true }).selectOption("9+");
  await click("可预览");
  await wait(".songTile");
  assert.equal(
    await p.locator(".songTile a").first().getAttribute("href"),
    "#preview?song=44&kind=standard&diff=4",
  );
  await p.locator(".songInfo").first().click();
  assert.equal(
    await p.locator("dialog .playLink").getAttribute("href"),
    "#preview?song=44&kind=standard&diff=4",
  );
  await close();
  await p.getByLabel("等级", { exact: true }).selectOption("12+");
  assert.equal(await p.locator(".songTile").count(), 0);
  await p.getByLabel("谱面类型").selectOption("dx");
  await wait(".songTile a");
  assert.equal(
    await p.locator(".songTile a").first().getAttribute("href"),
    "#preview?song=44&kind=dx&diff=5",
  );
  await p.locator(".songTile .saveSong").first().click();
  await click("收藏");
  assert.equal(await p.locator(".songTile").count(), 1);
  await click("成绩总览");
  await wait(".scoreRow");
  await click("深色模式");
  await wait("html[data-theme=dark]");
  if (!showcase) {
    await click("查询玩家");
    await click("水鱼查分器");
    await click("QQ 号");
    await close();
    await click("查询玩家");
    await click("落雪查分器");
    await wait("dialog input");
    await close();
  } else {
    await click("切换档案");
    await click("AstroDX");
    await wait("dialog .drop");
    await close();
  }
  console.log("Pages, filters, library, preview, favorites, sources, theme OK");
  await p.setViewportSize({ width: 390, height: 840 });
  await p.locator(".scoreRow").first().click();
  await wait(".sheetHandle");
  await p.locator("dialog").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  const box = await p.locator(".sheetHandle").boundingBox();
  assert.equal((await p.locator("dialog").boundingBox()).width, 390);
  await p.mouse.move(box.x + box.width / 2, box.y + 10);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width / 2, box.y + 165, { steps: 9 });
  await p.mouse.up();
  await p.locator("dialog").waitFor({ state: "detached" });
  await click("上传成绩");
  await click("AstroDX");
  await p.locator("input[type=file]").setInputFiles("tests/fixtures/adx-example.json");
  await p.locator(".fileInfo").waitFor();
  await p.getByPlaceholder("AstroDX").fill("测试玩家");
  await click("确认上传 2 条");
  await p.getByText("测试玩家", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("测试玩家", { exact: true }).waitFor();
  assert.equal(await p.locator(".scoreRow").count(), 2);
  await click("成绩查询");
  await click("上传记录");
  await p.locator(".batchRow").first().click();
  await p.locator(".batchRow small").first().waitFor();
  assert.equal(await p.locator(".batchRow").count(), 2);
  await close();
  await click("偏好设置");
  await click("账号与数据");
  const event = p.waitForEvent("download");
  await p.getByText("导出成绩 JSON").click();
  const archive = JSON.parse(
    await readFile(await (await event).path(), "utf8"),
  );
  assert.equal(archive.scores.length, 2);
  await click("删除当前档案");
  await click("再次点击，删除档案和本机训练记录");
  await wait(".archiveStart");
  console.log("Mobile ADX upload, reload, export, deletion OK");
} finally {
  await b.close();
}
