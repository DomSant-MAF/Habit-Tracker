// Draws the app icon: a year of 12 months filling up around a tick.
// Run with: node scripts/icons.mjs (needs Playwright), then npm run stamp.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const FILLED = 9, R = 34, GAP = 9;
const at = deg => { const a = (deg - 90) * Math.PI / 180; return `${(50 + R * Math.cos(a)).toFixed(2)} ${(50 + R * Math.sin(a)).toFixed(2)}`; };
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
const months = Array.from({ length: 12 }, (_, i) => {
  const colour = i < FILLED ? mix([255, 214, 92], [255, 104, 87], i / (FILLED - 1)) : 'rgb(255 255 255 / .28)';
  return `<path d="M${at(i * 30 + GAP)}A${R} ${R} 0 0 1 ${at(i * 30 + 30 - GAP)}" stroke="${colour}" stroke-width="8"/>`;
}).join('');
const svg = size => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100" style="display:block">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3f8dff"/><stop offset="1" stop-color="#2430c9"/></linearGradient></defs>
  <rect width="100" height="100" fill="url(#g)"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">${months}</g>
  <path d="M36 51.5l9.8 9.8L64.5 41" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const browser = await chromium.launch();
for (const size of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0">${svg(size)}`);
  await page.screenshot({ path: fileURLToPath(new URL(`../docs/icons/${size}.png`, import.meta.url)) });
}
await browser.close();
