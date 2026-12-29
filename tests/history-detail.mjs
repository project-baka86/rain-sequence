import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 720 },
    serviceWorkers: "block",
  });
  await useProfile(p);
  p.setDefaultTimeout(10000);
  await p.route("https://**/*", (r) => r.abort());
  const at = "2026-04-10T12:00:00Z";
  const base = {
    id: 1516,
    title: "Aegleseeker",
    type: "dx",
    index: 3,
    achievement: 100,
    dx: 2300,
    ra: 300,
    fc: "",
    fs: "",
    time: at,
    timeSource: "upload",
  };
  const items = [
    {
      ...base,
      type: "standard",
      index: 4,
      id: 834,
      title: "Test",
      ra: 320,
      achievement: 100.5,
      timeSource: "last",
    },
    { ...base, previous: 99 },
  ];
  await p.route("**/api/uploads?*", (r) =>
    r.fulfill({
      json: {
        rows: [{ id: 7, source: "local", at, count: 2, added: 1, improved: 1 }],
        more: false,
      },
    }),
  );
  let attempts = 0;
  await p.route("**/api/uploads/7", (r) => {
    assert.equal(r.request().method(), "GET");
    attempts++;
    if (attempts === 1)
      return r.fulfill({ status: 503, json: { error: "服务忙" } });
    return r.fulfill({ json: attempts === 2 ? items.slice(0, 1) : items });
  });
  await p.goto((process.env.APP || "http://localhost:3000") + "/#scores");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("上传记录");
  await p.locator("button.batchRow").first().click();
  const rows = p.locator("dialog div.batchRow");
  await p.getByText("服务忙").waitFor();
  const search = p.getByLabel("搜索本批曲名或 ID");
  await search.fill("1516");
  await click("重新读取明细");
  await p.getByText("批次明细不完整，请重新读取。").waitFor();
  for (const name of ["导出 JSON", "删除记录"]) {
    assert.ok(await p.getByRole("button", { name, exact: true }).isDisabled());
  }
  await click("重新读取明细");
  await rows.first().waitFor();
  assert.equal(attempts, 3);
  assert.equal(await search.inputValue(), "1516");
  assert.equal(await rows.count(), 1);
  await search.fill("");
  assert.match(await rows.last().innerText(), /上传时间/);
  assert.match(await rows.first().innerText(), /最后游玩时间/);
  assert(
    await rows
      .first()
      .evaluate(
        (el) =>
          getComputedStyle(el).display === "flex" &&
          el.closest("dialog").scrollWidth <= el.closest("dialog").clientWidth,
      ),
  );
  const order = p.getByLabel("批次排序");
  for (const value of ["ra", "achievement"]) {
    await order.selectOption(value);
    assert.match(await rows.first().innerText(), /Test/);
  }
  await order.selectOption("gain");
  assert.match(await rows.first().innerText(), /[+]1[.]0000%.*Aegleseeker/);
  const filter = p.getByLabel("达成率变化");
  await filter.selectOption("other");
  await p.getByText("无匹配成绩").waitFor();
  await filter.selectOption("improved");
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /Aegleseeker/);
  await filter.selectOption("new");
  assert.match(await rows.first().innerText(), /Test/);
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    click("导出 JSON"),
  ]);
  const buffer = await readFile(await file.path());
  assert.deepEqual(JSON.parse(buffer).items, items);
  await p.keyboard.press("Escape");
  await click("上传成绩");
  await click("本地档案");
  await p.locator("dialog input[type=file]").setInputFiles({
    name: file.suggestedFilename(),
    mimeType: "application/json",
    buffer,
  });
  await p.locator(".importTimes").waitFor();
  assert.match(
    await p.locator(".importTimes").innerText(),
    /最后游玩 1 张 · 上传 1 张/,
  );
  console.log(
    "Mobile batch filters, timestamp labels, CSS and export/reimport passed",
  );
} finally {
  await browser.close();
}
