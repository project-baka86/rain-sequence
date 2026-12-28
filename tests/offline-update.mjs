import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { sample } from "../server/demo.ts";

// Serve the built worker with a different cache name for each simulated release.
const worker = readFileSync("dist/sw.js", "utf8");
const demo = sample();
const songs = [
  {
    id: 1,
    title: "Chart",
    artist: "Artist",
    difficulties: { dx: [], standard: [] },
  },
];
let release = "stable";
const server = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.url === "/sw.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(worker.replace(/maipulse-[a-f0-9]{16}/, "maipulse-" + release));
  } else if (req.url === "/api/songs") {
    res.end(JSON.stringify(release === "badSongs" ? [] : songs));
  } else if (req.url === "/api/demo") {
    res.end(JSON.stringify(release === "badDemo" ? { source: "local" } : demo));
  } else {
    res.setHeader("Content-Type", "text/html");
    res.end("<p>Offline shell</p>");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  for (release of ["badSongs", "badDemo"]) {
    const state = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("no update result")),
          15000,
        );
        registration.onupdatefound = () => {
          const worker = registration.installing;
          worker.onstatechange = () => {
            if (["redundant", "installed"].includes(worker.state)) {
              clearTimeout(timeout);
              resolve(worker.state);
            }
          };
        };
        registration.update().catch(reject);
      });
    });
    assert.equal(state, "redundant");
    assert.deepEqual(await page.evaluate(() => caches.keys()), [
      "maipulse-stable",
    ]);
    assert.equal(
      await page.evaluate(
        async () => (await (await fetch("/api/demo")).json()).source,
      ),
      "demo",
    );
  }
  await page.context().setOffline(true);
  await page.reload();
  assert.equal(await page.locator("p").innerText(), "Offline shell");
  assert.equal(
    await page.evaluate(
      async () => (await (await fetch("/api/demo")).json()).source,
    ),
    "demo",
  );
  console.log(
    "Rejected broken catalog and demo updates, retained offline shell and public demo",
  );
} finally {
  await browser.close();
  server.close();
}
