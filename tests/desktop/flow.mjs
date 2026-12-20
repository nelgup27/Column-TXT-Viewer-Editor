import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
const cl = await p.locator('#columns .column-line').first().boundingBox(); await p.mouse.click(cl.x + 5, cl.y + 5);
const st = () => p.evaluate(() => { const t = document.querySelector('#columns textarea'); const c = t && t.closest('.column'); return { cols: document.querySelectorAll('#columns .column:not(.collapsed)').length, editCol: c && c.dataset.index, left: c && Math.round(c.getBoundingClientRect().left), focus: document.activeElement.tagName, taScroll: t && t.scrollTop }; });
for (let i = 1; i <= 24; i++) { await p.keyboard.type('Line ' + i + ' some text here'); if (i < 24) await p.keyboard.press('Enter'); }
await p.waitForTimeout(900);
console.log('after 24 lines', await st());
for (let i = 25; i <= 45; i++) { await p.keyboard.press('Enter'); await p.keyboard.type('Line ' + i + ' more'); }
await p.waitForTimeout(900);
console.log('after 45 lines', await st());
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
const txt = await p.evaluate(() => [...document.querySelectorAll('#columns .column')].map(c => { const ls = [...c.querySelectorAll('.column-line')].map(l => l.textContent); return ls[0] + '..' + ls[ls.length - 1] + ' (' + ls.length + ')'; }));
console.log(txt);
// Break then undo
const l = await p.locator('#columns .column').nth(1).locator('.column-line').nth(5).boundingBox(); await p.mouse.click(l.x + 5, l.y + 5); await p.keyboard.press('Home'); await p.keyboard.press('Control+Enter'); await p.waitForTimeout(900);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
const pos = () => p.evaluate(() => [...document.querySelectorAll('#columns .column')].map(c => Math.round(c.getBoundingClientRect().left)));
console.log('after break', await pos());
await p.evaluate(() => { document.getElementById('reader').scrollLeft += 900; }); await p.waitForTimeout(200);
await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(900);
console.log('after view undo', await pos(), await p.textContent('#status'));
console.log('errors', errs); await b.close();
