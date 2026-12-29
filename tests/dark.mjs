import { useProfile } from "./use-profile.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const theme = process.env.THEME || "dark";
const base = process.env.APP || "http://localhost:3000";
try {
  const page = await browser.newPage({
    viewport: { width: Number(process.env.WIDTH || 1280), height: 920 },
    colorScheme: theme,
    serviceWorkers: "block",
  });
  await useProfile(page);
  await page.route("https://**/*", (r) => r.abort());
  await page.addInitScript(
    ({ accent, theme }) =>
      localStorage.setItem(
        "maipulse.preferences",
        JSON.stringify({ theme, accent, less: true }),
      ),
    { accent: process.env.ACCENT || "blue", theme },
  );
  const errors = [];
  for (const route of [
    "overview",
    "scores",
    "best",
    "songs",
    "train",
    "preview",
    "lab",
    "settings?show=appearance",
    "login",
  ]) {
    await page.goto(base + "/#" + route);
    await page.waitForSelector(`html[data-theme=${theme}] main`);
    await page.waitForTimeout(600);
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    if (overflow > 1) errors.push([route, overflow + "px overflow"]);
    if (process.env.CAPTURE)
      await page.screenshot({
        path: process.env.CAPTURE + "/" + route.split("?")[0] + ".png",
      });
    // Hide text without changing layout or the actual gradients underneath.
    const sheet = await page.addStyleTag({
      content:
        "*{-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}",
    });
    const bg = await page.screenshot();
    await sheet.evaluate((el) => el.remove());
    const results = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = "data:image/png;base64," + base64;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const rgba = ctx.getImageData(0, 0, innerWidth, innerHeight).data;
      const lum = (channels) =>
        channels.reduce(
          (sum, n, i) =>
            sum +
            [0.2126, 0.7152, 0.0722][i] *
              (n <= 10.31475 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4),
          0,
        );
      const issues = new Map();
      let checked = 0,
        min = 100;
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      while (walker.nextNode()) {
        const n = walker.currentNode,
          el = n.parentElement;
        if (
          !n.textContent.trim() ||
          el.closest("script,style,svg,option,[hidden]")
        )
          continue;
        const s = getComputedStyle(el);
        if (s.visibility !== "visible") continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        if (!r.width || r.bottom > innerHeight || r.top < 0) continue;
        const x = Math.floor(r.x + r.width / 2),
          y = Math.floor(r.y + r.height / 2);
        if (!el.contains(document.elementFromPoint(x, y))) continue;
        let alpha = 1;
        for (let a = el; a; a = a.parentElement)
          alpha *= +getComputedStyle(a).opacity;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = s.color;
        ctx.fillRect(0, 0, 1, 1);
        const color = ctx.getImageData(0, 0, 1, 1).data;
        alpha *= color[3] / 255;
        if (!alpha) continue;
        const i = 4 * (y * innerWidth + x),
          back = Array.from(rgba.slice(i, i + 3)),
          fg = back.map((v, j) => v * (1 - alpha) + color[j] * alpha);
        const l = lum(fg),
          b = lum(back),
          ratio = (Math.max(l, b) + 0.05) / (Math.min(l, b) + 0.05);
        checked++;
        min = Math.min(min, ratio);
        if (
          ratio <
          (parseFloat(s.fontSize) >= (+s.fontWeight >= 700 ? 18.67 : 24)
            ? 3
            : 4.5)
        ) {
          const key =
            el.parentElement.className + ">" + el.tagName + "." + el.className;
          if (!issues.has(key) || issues.get(key)[0] > ratio)
            issues.set(key, [
              +ratio.toFixed(2),
              n.textContent.trim().slice(0, 14),
              s.color,
              back.join(","),
            ]);
        }
      }
      return { checked, min: min.toFixed(2), issues: [...issues] };
    }, bg.toString("base64"));
    console.log(
      route,
      results.checked,
      results.min,
      JSON.stringify(results.issues),
    );
    assert(results.checked > 0);
    errors.push(...results.issues);
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
