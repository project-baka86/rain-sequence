import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const auth = await b.newPage({ serviceWorkers: "block" });
  const requests = [];
  auth.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await auth.route("https://**/*", (r) => r.abort());
  await auth.goto((process.env.APP || "http://localhost:3000") + "/#login");
  await auth.locator(".authForm").waitFor();
  assert(
    !requests.some((path) => /^\/api\/(demo|songs|aliases|config)$/.test(path)),
  );
  await auth.route(
    /\/api\/demo(?:\.json)?$/,
    (r) => r.fulfill({ json: { source: "demo", scores: [] } }),
    { times: 1 },
  );
  await auth.locator(".authReturn").click();
  await auth
    .getByRole("button", { name: "重新加载", exact: true })
    .click({ timeout: 10000 });
  await auth.locator(".idPlate").waitFor();
  await auth.locator("body").press("Control+k");
  await auth.getByRole("combobox", { name: "快速搜索" }).waitFor();
  await auth.keyboard.press("Escape");
  await auth.locator("dialog[open]").waitFor({ state: "hidden" });
  await auth.close();
  for (const route of ["overview", "scores"]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 850 },
      serviceWorkers: "block",
    });
    await p.route("https://**/*", (r) => r.abort());
    await p.goto((process.env.APP || "http://localhost:3000") + "/#" + route, {
      waitUntil: "domcontentloaded",
    });
    await p
      .locator(route === "overview" ? ".idPlate" : ".scoreRow")
      .first()
      .waitFor();
    const ready = await p.evaluate(() => performance.now());
    await p.waitForTimeout(750);
    const metrics = await p.evaluate(() => {
      const resources = performance.getEntriesByType("resource");
      const scripts = resources.filter((r) => r.name.endsWith(".js"));
      return {
        js: scripts.reduce((n, r) => n + r.decodedBodySize, 0),
        art: resources.filter((r) => /\/assets\/.*\.webp$/.test(r.name)).length,
        analysis: scripts.some((r) => r.name.includes("/Insights-")),
      };
    });
    assert(!metrics.analysis);
    assert(metrics.js > 0 && metrics.js < 800000, "Startup JS budget exceeded");
    console.log(route, Math.round(ready), metrics);
    await p.close();
  }
} finally {
  await b.close();
}
