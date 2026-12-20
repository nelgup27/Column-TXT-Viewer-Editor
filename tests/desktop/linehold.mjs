import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const text = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} text`).join('\n');
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
await p.waitForTimeout(500);
for (const n of [5, 12]) { const row = p.locator('#columns .column-line', { hasText: new RegExp(`^Line ${n+1} text$`) }).first(); const rb = await row.boundingBox();
  await p.mouse.click(rb.x + 5, rb.y + 5, { button: 'right' }); await p.waitForTimeout(200);
  await p.click('#context-menu [data-action="break-line"]'); await p.waitForTimeout(400); }
const handles = () => p.locator('.resize-handle');
const drag = async i => { const h = await handles().nth(i).boundingBox(); await p.mouse.move(h.x+4,h.y+300); await p.mouse.down(); await p.mouse.move(h.x+60,h.y+300,{steps:4}); await p.mouse.up(); await p.waitForTimeout(300); };
await drag(0); await drag(1);
const info = () => p.evaluate(() => ({ breaks: document.querySelectorAll('.column.break-after').length, resets: document.querySelectorAll('.reset-width-button').length, wraps: document.querySelectorAll('.wrap-column-button.active').length }));
console.log('start', await info());
const openMenu = async i => { const h = await handles().nth(i).boundingBox(); await p.mouse.click(h.x+4, h.y+100, { button: 'right' }); await p.waitForTimeout(200); };
const hold = async sel => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x+20, bb.y+10); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up(); await p.waitForTimeout(300); };
// wrap two columns via click, then hold to reset all
await openMenu(0); await p.click('#line-menu [data-action="wrap"]'); await p.waitForTimeout(300);
await openMenu(1); await p.click('#line-menu [data-action="wrap"]'); await p.waitForTimeout(300);
console.log('after 2 wrap clicks', await info());
await openMenu(0); console.log('title', await p.getAttribute('#line-menu [data-action="wrap"]', 'title'));
await hold('#line-menu [data-action="wrap"]'); console.log('after wrap hold', await info(), 'menu hidden', await p.$eval('#line-menu', m => m.hidden));
await openMenu(0); await hold('#line-menu [data-action="reset"]'); console.log('after reset hold', await info());
await openMenu(0); await hold('#line-menu [data-action="remove-break"]'); console.log('after remove hold', await info());
// round button click right after a menu action still works
await openMenu(0); await p.click('#line-menu [data-action="wrap"]'); await p.waitForTimeout(200);
const h = await handles().first().boundingBox(); await p.mouse.move(h.x+4, h.y+200); await p.waitForTimeout(200);
await p.locator('.wrap-column-button').first().click(); await p.waitForTimeout(300);
console.log('round button after menu (expect 0 active)', await info());
console.log('errors', errs); await b.close();
