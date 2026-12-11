import { defineConfig } from "vite";

export default defineConfig({
  root: "src",
  base: "./",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    target: "es2019",
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
});