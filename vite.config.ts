import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync } from "node:fs";
export default defineConfig({
  plugins: [react()],
  define: {
    __JACKETS__: JSON.stringify(
      readdirSync("public/jackets")
        .filter((f) => f.endsWith(".webp"))
        .map((f) => Number(f.split(".")[0])),
    ),
  },
});
