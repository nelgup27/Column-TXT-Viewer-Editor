import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const w of [1288, 1900]) {
const p = await (await b.newContext({ viewport: { width: w, height: 717 } })).newPage();
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.keyboard.press('Control+n'); await p.waitForTimeout(400); await p.keyboard.press('Escape');
await p.mouse.move(600, 500); await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(400);
const r = await p.evaluate(() => { const g = document.getElementById('app-settings').getBoundingClientRect(); const h = document.querySelector('header'); return [Math.round(g.right), Math.round(h.getBoundingClientRect().right), h.scrollWidth > h.clientWidth]; });
console.log(w, 'gear right / header right / scrolls', r);
await p.screenshot({ path: `/tmp/tests/gear2-${w}.png` });
await p.close();
}
await b.close();
