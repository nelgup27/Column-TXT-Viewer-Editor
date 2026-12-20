import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const text = Array.from({ length: 80 }, (_, i) => `Line ${i + 1} text`).join('\n');
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
await p.waitForTimeout(500);
const row = p.locator('#columns .column-line').nth(5); const rb = await row.boundingBox();
await p.mouse.click(rb.x + 5, rb.y + 5, { button: 'right' }); await p.waitForTimeout(200);
await p.click('#context-menu [data-action="break-line"]'); await p.waitForTimeout(400);
const tx = () => p.$$eval('.column-text', x => x.slice(0,3).map(e => Math.round(e.getBoundingClientRect().left)));
const before = await tx();
for (const i of [0, 1]) { const h = await p.locator('.resize-handle').nth(i).boundingBox(); await p.mouse.move(h.x+4,h.y+300); await p.mouse.down(); await p.mouse.move(h.x+60,h.y+300,{steps:4}); await p.mouse.up(); await p.waitForTimeout(300); }
console.log('custom cols', await p.$$eval('.column.custom-width', x => x.map(c => getComputedStyle(c).borderRightWidth)));
await p.mouse.move(700, 790); await p.waitForTimeout(300);
const c0 = await p.locator('.column').first().boundingBox();
await p.screenshot({ path: '/tmp/tests/thick.png', clip: { x: c0.x + c0.width - 300, y: 40, width: 900, height: 300 } });
console.log(await p.$$eval(".resize-handle", x => x.slice(0,4).map(h => h.title))); console.log("errors", errs); await b.close();
