import pkg from "./package.json" with { type: "json" };
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync } from "node:fs";
export default defineConfig({
  plugins: [react()],
  // Keep framework code cacheable between app releases.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  define: {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(pkg.version),
    __JACKETS__: JSON.stringify(
      readdirSync("public/jackets")
        .filter((f) => f.endsWith(".webp"))
        .map((f) => Number(f.split(".")[0])),
    ),
  },
});
