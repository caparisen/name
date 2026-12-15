import { defineConfig } from "vite";
import { rm } from "node:fs/promises";
import path from "node:path";

const repoRoot = import.meta.dirname;

export default defineConfig(({ command }) => ({
  root: "src",
  base: "./",
  plugins:
    command === "build"
      ? [
          {
            name: "clean-root-assets",
            async buildStart() {
              await rm(path.join(repoRoot, "assets"), { recursive: true, force: true });
            },
          },
        ]
      : [],
  build: {
    // 发布目录就是仓库根目录（GitHub Pages 指向 main /）
    outDir: command === "build" ? ".." : "dist",
    emptyOutDir: false,
    target: "es2019",
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
}));
