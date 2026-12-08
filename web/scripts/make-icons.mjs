// Rasterise public/favicon.svg into the PWA icons. Needs Playwright's Chromium
// (or CHROMIUM=/path/to/Chromium). Run from web/: npm run icons
import { chromium } from 'playwright-core';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');

function findChromium() {
  if (process.env.CHROMIUM && existsSync(process.env.CHROMIUM)) return process.env.CHROMIUM;
  const base = path.join(process.env.HOME ?? '', 'Library/Caches/ms-playwright');
  if (!existsSync(base)) return null;
  const dirs = readdirSync(base).filter(d => d.startsWith('chromium')).sort().reverse();
  for (const d of dirs) {
    for (const rel of ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium']) {
      const p = path.join(base, d, rel);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

const exe = findChromium();
if (!exe) {
  console.error('No Chromium found. Set CHROMIUM=/path/to/Chromium and rerun.');
  process.exit(1);
}

const browser = await chromium.launch({ executablePath: exe, headless: true });
async function shot(name, size, html) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(root, 'public', name), omitBackground: false });
  await page.close();
  console.log(name);
}
const full = `<!doctype html><style>html,body{margin:0;background:#1D2B24}svg{width:100vw;height:100vh;display:block}</style>${svg}`;
const mask = `<!doctype html><style>html,body{margin:0;height:100%;background:#EEF6F1;display:grid;place-items:center}svg{width:68%;height:68%}</style>${svg}`;
await shot('icon-512.png', 512, full);
await shot('icon-192.png', 192, full);
await shot('apple-touch-icon.png', 180, full);
await shot('icon-maskable-512.png', 512, mask);
await browser.close();
