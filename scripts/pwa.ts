import { validCatalog, validDemo } from "../shared/catalogCheck.ts";
import { artworkPath } from "../shared/artCache.ts";
import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const preview = process.argv.includes("--preview");
const dir = preview ? "dist-preview" : "dist";
// Only public, same-origin resources. No personal archives, login callbacks or OAuth requests.
const urls = [
  "/",
  "/manifest.webmanifest",
  "/dragon.webp",
  "/banner.webp",
  "/logo.svg",
  "/nether-quartz.png",
  "/app-192.png",
  "/app-512.png",
  "/app-180.png",
  "/app-mask.png",
  ...readdirSync(dir + "/assets")
    .filter((s) => /\.(js|css)$|latin-wght|^UI_.*\.webp$/.test(s))
    .map((s) => "/assets/" + s),
  ...(preview
    ? [
        "/api/config.json",
        "/api/demo.json",
        "/api/songs.json",
        "/example.json",
        "/adx-example.json",
      ]
    : ["/api/demo", "/api/config", "/api/songs"]),
];
const hash = createHash("sha256");
for (const uri of urls)
  if (!uri.startsWith("/api/") || preview)
    hash.update(readFileSync(dir + (uri === "/" ? "/index.html" : uri)));
const body =
  `const validDemo=${validDemo};\n` +
  `const validCatalog=${validCatalog};\n` +
  `const artworkPath=${artworkPath};\n` +
  readFileSync("scripts/worker.js", "utf8");
const cache = "maipulse-" + hash.update(body).digest("hex").slice(0, 16);
writeFileSync(
  dir + "/sw.js",
  "const version=" +
    JSON.stringify(cache) +
    ",files=" +
    JSON.stringify(urls) +
    ";\n" +
    body,
);
