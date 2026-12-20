import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const text = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} text`).join('\n');
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
await p.waitForTimeout(500);
// add a break at line 6 via right-click menu
const row = p.locator('#columns .column-line').nth(5); const rb = await row.boundingBox();
await p.mouse.click(rb.x + 5, rb.y + 5, { button: 'right' }); await p.waitForTimeout(200);
await p.click('#context-menu [data-action="break-line"]'); await p.waitForTimeout(400);
// resize column 1
const h = p.locator('.resize-handle').first(); const hb = await h.boundingBox();
await p.mouse.move(hb.x + 5, hb.y + 300); await p.mouse.down(); await p.mouse.move(hb.x + 80, hb.y + 300, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
console.log('break-after cols', await p.$$eval('.column.break-after', x => x.length), '| stray break-lines', await p.$$eval('.break-line', x => x.length));
const h2 = await p.locator('.resize-handle').first().boundingBox();
await p.mouse.move(h2.x + 5, h2.y + 200); await p.waitForTimeout(400);
console.log('stack buttons', await p.$$eval('.resize-handle', x => x[0].querySelectorAll('.column-tool').length), await p.$$eval('.resize-handle .column-tool', x => x.slice(0,3).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().width))));
await p.screenshot({ path: '/tmp/tests/colline.png', clip: { x: Math.max(0, h2.x - 250), y: 40, width: 500, height: 700 } });
// remove break via its button
await p.locator('.remove-break-button').click(); await p.waitForTimeout(400);
console.log('after remove: break-after', await p.$$eval('.column.break-after', x => x.length));
await p.keyboard.press('Control+Tab'); await p.waitForTimeout(200);
console.log('clean view after Ctrl+Tab', await p.evaluate(() => document.body.classList.contains('clean')));
await p.keyboard.press('Control+Tab'); await p.waitForTimeout(200);
console.log('clean view after 2nd Ctrl+Tab', await p.evaluate(() => document.body.classList.contains('clean')));
console.log('errors', errs); await b.close();
