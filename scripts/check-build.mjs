import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const distDir = 'dist';
const indexPath = path.join(distDir, 'index.html');

if (!existsSync(indexPath)) {
  console.error('check-build: dist/index.html missing, run vite build first');
  process.exit(1);
}

const html = await readFile(indexPath, 'utf8');
const cssMatch = /assets\/[^"]+\.css/.exec(html);
if (!cssMatch) {
  console.error('check-build: no stylesheet referenced by dist/index.html');
  process.exit(1);
}

const css = await readFile(path.join(distDir, cssMatch[0]), 'utf8');
const requiredCssMarkers = [
  '--f7-font-family',
  'work-sans-medium',
  '.chip.elchip',
  '.row-alt',
  '#fav-panel',
  '#search-toolbar',
];

const missing = requiredCssMarkers.filter((marker) => !css.includes(marker));
if (missing.length > 0) {
  console.error('check-build: custom stylesheet is incomplete, missing:', missing.join(', '));
  process.exit(1);
}

const fontFiles = (await readdir(path.join(distDir, 'assets'))).filter((name) => name.endsWith('.woff2'));
if (fontFiles.length === 0) {
  console.error('check-build: work sans font asset missing');
  process.exit(1);
}

console.log(`check-build: ok (${cssMatch[0]}, font ${fontFiles[0]})`);
