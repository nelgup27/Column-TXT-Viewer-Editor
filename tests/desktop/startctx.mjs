import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => { window.__prev = []; document.addEventListener('contextmenu', e => setTimeout(() => window.__prev.push(e.defaultPrevented)), false); });
for (const [x, y] of [[640, 360], [100, 600], [1200, 100]]) { await p.mouse.click(x, y, { button: 'right' }); await p.waitForTimeout(200); }
console.log('prevented', await p.evaluate(() => window.__prev));
console.log('menus visible', await p.evaluate(() => [...document.querySelectorAll('#context-menu, #app-menu, #popover, .menu')].filter(m => m.offsetParent && !m.hidden).map(m => m.id || m.className)));
await p.keyboard.press('Escape');
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
const l0 = await p.locator('#columns .column-line').first().boundingBox();
await p.mouse.click(l0.x + 20, l0.y + 5, { button: 'right' }); await p.waitForTimeout(300);
console.log('text menu with file', await p.evaluate(() => !document.getElementById('context-menu').hidden));
await p.click('#context-menu [data-action="header-settings"]'); await p.waitForTimeout(300);
await p.screenshot({ path: '/tmp/tests/startctx.png' });
console.log('errors', errs); await b.close();
