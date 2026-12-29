import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const base = process.env.APP || "http://localhost:3108";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const name = "test" + Date.now(),
  password = crypto.randomUUID();
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  p.setDefaultTimeout(11000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  const shot = async (file) => {
    await p.waitForTimeout(560);
    if (process.env.SHOTS)
      await p.screenshot({
        path: process.env.SHOTS + "/" + file + ".png",
        fullPage: true,
      });
  };
  const fill = async () => {
    await p.locator("[name=username]").fill(name);
    await p.locator("[name=password]").fill(password);
  };
  await p.goto(base + "/#login");
  await shot("maiPulse-login");
  await p.getByText("注册", { exact: true }).click();
  await p.setViewportSize({ width: 390, height: 850 });
  await shot("maiPulse-register");
  await fill();
  await p.locator("[name=confirmation]").fill("incorrectpassword");
  await p.locator("[type=submit]").click();
  await p.getByRole("alert").waitFor();
  await p.locator("[name=confirmation]").fill(password);
  await p.locator("[type=submit]").click();
  await p.locator(".siteAccount").getByText(name).waitFor();
  const headers = { "x-mai-client": "web" };
  const result = await p.request.post(base + "/api/import/local?confirm=1", {
    headers: { ...headers, "content-type": "application/octet-stream" },
    data: await readFile("tests/fixtures/example.json"),
  });
  assert.equal(result.status(), 200);
  await p.getByText("退出登录", { exact: true }).click();
  await p.locator(".siteAccount a").waitFor();
  assert.equal(
    (await p.request.get(base + "/api/archive/local")).status(),
    404,
  );
  await p.locator(".siteAccount a").click();
  await fill();
  await p.locator("[type=submit]").click();
  await p.locator(".siteAccount").getByText(name).waitFor();
  assert.equal(
    (await p.request.get(base + "/api/archive/local")).status(),
    200,
  );
  console.log(
    "Registration, validation, logout, login, archive isolation passed",
  );
} finally {
  await browser.close();
}
