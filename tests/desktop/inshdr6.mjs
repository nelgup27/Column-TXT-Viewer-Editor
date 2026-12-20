import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => { localStorage.setItem('column-txt-insert-headers', JSON.stringify([{id:'a',text:'Part {n}'},{id:'b',text:'# Heading'}])); localStorage.setItem('column-txt-insert-header','b'); });
await p.reload();
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from('One.\nTwo.') }); await p.waitForTimeout(400);
const r = await p.locator('#columns .column-line', { hasText: 'Two' }).first().boundingBox(); await p.mouse.click(r.x + 5, r.y + 5, { button: 'right' }); await p.waitForTimeout(200);
await p.dispatchEvent('#context-menu [data-action="insert-header"]', 'pointerdown');
await p.evaluate(() => {}); 
// open dialog via hold: simpler to call through keyboard? use hold by mouse
const bb = await p.locator('#context-menu [data-action="insert-header"]').boundingBox();
await p.mouse.move(bb.x + 20, bb.y + 5); await p.mouse.down(); await p.waitForTimeout(1600); await p.mouse.up(); await p.waitForTimeout(300);
console.log('dialog open', await p.evaluate(() => !document.getElementById('insert-header-dialog').hidden), 'btn', await p.textContent('[data-ih="insert"]'));
await p.locator('.ih-list input[value="a"]').check(); await p.click('[data-ih="insert"]'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
console.log('lines', await p.$$eval('#columns .column-line', ls => ls.map(l => l.textContent)), 'default', await p.evaluate(() => localStorage.getItem('column-txt-insert-header')));
console.log('errors', errs); await b.close();
