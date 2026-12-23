import { writeFileSync, mkdirSync } from "node:fs";
import { songs, newVersion } from "../server/charts.ts";
import { sample } from "../server/demo.ts";
const root = "dist-preview/api";
mkdirSync(root, { recursive: true });
for (const [path, value] of Object.entries({
  demo: sample(),
  songs,
  config: { friendCode: false, version: newVersion },
}))
  writeFileSync(root + "/" + path + ".json", JSON.stringify(value));
