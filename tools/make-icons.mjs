// Generuje ikony aplikacji z grafiki gry. Uruchom: node tools/make-icons.mjs (przy działającym serwerze na :8765)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
import fs from 'node:fs';
const b = await chromium.launch();
const p = await b.newPage();
await p.goto('http://localhost:8765/index.html');
for (const size of [180, 192, 512]) {
  const url = await p.evaluate(async (size) => {
    const { drawBuilding } = await import('./js/render.js');
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), k = size / 100;
    g.scale(k, k);
    g.fillStyle = '#86b85e'; g.fillRect(0, 0, 100, 100);
    g.fillStyle = '#79ab54'; g.beginPath(); g.ellipse(50, 96, 70, 26, 0, 0, 7); g.fill();
    g.fillStyle = '#d3b27a'; g.beginPath(); g.ellipse(50, 84, 30, 7, 0, 0, 7); g.fill();
    drawBuilding(g, 'house', 50, 80, 110);
    return c.toDataURL('image/png');
  }, size);
  fs.writeFileSync(`icons/icon-${size}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await b.close();
