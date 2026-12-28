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
  const catalog = list.find((path) => /^\/api\/songs(\.json)?$/.test(path));
  assert.ok(catalog);
  const readCatalog = () =>
    p.evaluate(async (path) => {
      const rows = await (await fetch(path)).json();
      return [rows.length, rows[0]?.title];
    }, catalog);
  const original = await readCatalog();
  assert.ok(original[0] > 0);
  let requests = 0;
  await p.context().route(
    "**" + catalog,
    (route) => {
      requests++;
      return route.fulfill({
        body: ["[]", "[{}]", "<html>error</html>"][requests - 1],
        contentType: "application/json",
      });
    },
    { times: 3 },
  );
  for (let i = 0; i < 3; i++) assert.deepEqual(await readCatalog(), original);
  assert.equal(requests, 3);
  assert.deepEqual(
    await p.evaluate(async (path) => {
      const rows = await (await caches.match(path)).json();
      return [rows.length, rows[0]?.title];
    }, catalog),
    original,
  );
  console.log("Cached catalog survived empty, malformed and HTML responses");
  const badge = list.find((path) => path.startsWith("/assets/UI_TTR_Rank_"));
  assert(badge);
  const backup = "/assets/123-test_image.webp";
  await p.evaluate(async (path) => {
    const cache = await caches.open((await caches.keys())[0]);
    await cache.put(path, new Response(new Uint8Array(1024)));
  }, backup);
  await p.getByLabel("偏好设置").click();
  await p.getByRole("button", { name: "缓存与应用", exact: true }).click();
  if (await p.getByText("完整服务", { exact: false }).count()) {
    const check = p.getByRole("button", { name: "核对服务器版本" });
    const health = await p.request.get(new URL("/healthz", p.url()).href);
    assert.equal(health.headers()["cache-control"], "no-store");
    assert.deepEqual(await health.json(), { ok: true, version });
    await check.click();
    await p.getByText("当前页面与服务器版本一致。").waitFor({ timeout: 5000 });
    for (const [json, expected] of [
      [{ ok: true }, "服务器未提供版本号"],
      [{ ok: true, version: "2.0.0-preview.1" }, "与当前页面不同"],
      [{ ok: false }, "暂时无法核对版本"],
    ]) {
      await p.route("**/healthz", (r) => r.fulfill({ json }), { times: 1 });
      await check.click();
      await p.getByText(expected, { exact: false }).waitFor({ timeout: 5000 });
    }
    await check.click();
    await p.getByText("当前页面与服务器版本一致。").waitFor({ timeout: 5000 });
    console.log("Version match, legacy server, mismatch and retry passed");
  }
  const clear = p.getByRole("button", { name: "清除图片缓存" });
  await clear.click({ timeout: 6000 });
  await p
    .getByText("0 张 · 0.00 MB", { exact: true })
    .waitFor({ timeout: 6000 });
  assert.deepEqual(
    await p.evaluate(
      async (paths) =>
        Promise.all(paths.map(async (path) => !!(await caches.match(path)))),
      [backup, badge, "/"],
    ),
    [false, true, true],
  );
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
  assert.deepEqual(await readCatalog(), original);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator(".prefBody").waitFor({ timeout: 9000 });
  console.log("Offline launch and install UI passed", list.length);
} finally {
  await browser.close();
}
