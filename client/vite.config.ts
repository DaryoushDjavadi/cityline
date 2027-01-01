import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { HIGHLIGHTS, NEWS } from "./src/ui/newsList.ts";

const root = path.dirname(fileURLToPath(import.meta.url));

const version = (JSON.parse(readFileSync(path.resolve(root, "../package.json"), "utf8")) as { version: string }).version;

// Pictures for the loading screen: the three newest things, then the best of the game
const fresh = NEWS.slice(0, 3);
const showcase = JSON.stringify([...fresh, ...HIGHLIGHTS.filter((one) => !fresh.some((other) => other.shot === one.shot))]).replaceAll("<", "\\u003c");

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  // The loading screen shows the version before any code has run
  plugins: [{ name: "version", transformIndexHtml: (html) => html.replaceAll("%VERSION%", version).replace("%SHOWCASE%", () => showcase) }],
  server: {
    host: true,
    port: 5173,
    fs: {
      allow: [path.resolve(root, "..")],
    },
  },
  build: {
    // three.js changes rarely: its own chunk stays cached across game updates.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes("node_modules/three/") ? "three" : undefined),
      },
    },
  },
});
