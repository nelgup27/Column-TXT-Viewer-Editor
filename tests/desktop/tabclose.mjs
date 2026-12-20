import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.setInputFiles('#file', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a\nb') }); await p.waitForTimeout(300);
await p.setInputFiles('#file', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('c\nd') }); await p.waitForTimeout(300);
const tabs = () => p.$$eval('.tab', t => t.length);
// case 1: editing (unchanged text), click close of active tab once
const l = await p.locator('.column-line').first().boundingBox(); await p.mouse.click(l.x + 3, l.y + 5); await p.waitForTimeout(200);
console.log('editing', await p.evaluate(() => !!document.querySelector('.column-editor')));
let c = await p.locator('.tab.active .tab-close').boundingBox(); await p.mouse.click(c.x + c.width/2, c.y + c.height/2); await p.waitForTimeout(300);
console.log('tabs after one click while editing (expect 1):', await tabs(), 'prompt', await p.evaluate(() => !document.getElementById('save-prompt').hidden));
// case 2: new file with typed text then one click -> prompt
await p.evaluate(() => document.getElementById('new').click()); await p.waitForTimeout(300); await p.keyboard.type('hello');
c = await p.locator('.tab.active .tab-close').boundingBox(); await p.mouse.click(c.x + c.width/2, c.y + c.height/2); await p.waitForTimeout(300);
console.log('new+typed one click: prompt', await p.evaluate(() => !document.getElementById('save-prompt').hidden));
console.log('errors', errs); await b.close();
