// node scripts/icons.mjs [export-directory]
import { chromium } from "playwright-core";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
const svg = await readFile("public/logo.svg", "utf8");
const variant = (dark) =>
  svg.replace(
    "@media (prefers-color-scheme: dark)",
    dark ? "@media all" : "@media not all",
  );
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  async function render(path, width, height, content) {
    await page.setViewportSize({ width, height });
    await page.setContent(
      "<style>body{margin:0}svg{display:block;width:100%}</style>" + content,
    );
    await page.screenshot({ path, omitBackground: true });
  }
  for (const [name, size, scale, rounded] of [
    ["180", 180, 0.88, false],
    ["192", 192, 0.88, true],
    ["512", 512, 0.88, true],
    ["mask", 512, 0.75, false],
  ]) {
    await render(
      "public/app-" + name + ".png",
      size,
      size,
      `<div style="display:grid;place-items:center;height:100%;border-radius:${rounded ? "22%" : 0};background:linear-gradient(145deg,#ceefff,white 43%,#e1e2ff);overflow:hidden">
      <div style="width:${scale * 100}%">${variant(false)}</div></div>`,
    );
  }
  const out = process.argv[2];
  if (out) {
    await mkdir(out, { recursive: true });
    await writeFile(join(out, "Quartz.svg"), svg);
    for (const dark of [false, true]) {
      const name = join(out, dark ? "Quartz-dark" : "Quartz-light");
      await writeFile(name + ".svg", variant(dark));
      await render(name + ".png", 2192, 576, variant(dark));
    }
    await render(
      join(out, "Quartz-preview.png"),
      960,
      720,
      [false, true]
        .map(
          (dark) =>
            `<div style="height:360px;background:${dark ? "#171e2b" : "#f5f8ff"};display:grid;place-items:center"><img width="672" src="data:image/svg+xml;base64,${Buffer.from(variant(dark)).toString("base64")}"></div>`,
        )
        .join(""),
    );
  }
} finally {
  await browser.close();
}
