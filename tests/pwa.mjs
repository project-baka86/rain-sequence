import { readFileSync } from "node:fs";
const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url)),
);
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 820 } });
  p.on("response", (r) => {
    if (!r.ok() && r.status() != 304) console.log(r.status(), r.url());
  });
  await p.goto(process.env.APP || "http://localhost:3000", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForFunction(() => navigator.serviceWorker?.controller, null, {
    timeout: 20000,
  });
  const list = await p.evaluate(async () =>
    (await (await caches.open((await caches.keys())[0])).keys()).map(
      (r) => new URL(r.url).pathname,
    ),
  );
  assert(list.includes("/manifest.webmanifest"));
  assert.equal(
    await p.locator("meta[name=application-version]").getAttribute("content"),
    version,
  );
  assert.equal(
    await p.evaluate(
      async () =>
        (await (await fetch("/manifest.webmanifest")).json()).short_name,
    ),
    "Quartz",
  );
  assert(
    !list.some(
      (s) =>
        s.startsWith("/api/") &&
        !/^\/api\/(songs|config|demo)(\.json)?$/.test(s),
    ),
  );
  await p.getByLabel("偏好设置").click();
  await p.getByRole("button", { name: "缓存与应用", exact: true }).click();
  const btn = p.getByRole("button", { name: "安装应用" }).last();
  await btn.waitFor();
  await p
    .getByText("Quartz " + version, { exact: false })
    .waitFor({ state: "attached", timeout: 5000 });
  await p.evaluate(() =>
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt"), {
        prompt: async () => {
          window.didPrompt = true;
          return { outcome: "dismissed" };
        },
      }),
    ),
  );
  await btn.click();
  assert(await p.evaluate(() => window.didPrompt));
  await btn.click();
  await p.locator(".installGuide").waitFor();
  await p.context().setOffline(true);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator(".prefBody").waitFor({ timeout: 9000 });
  console.log("Offline launch and install UI passed", list.length);
} finally {
  await browser.close();
}
