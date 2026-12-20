import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(Array.from({length: 200}, (_, i) => 'Line number ' + i).join('\n')) });
await p.waitForTimeout(500); await p.mouse.move(600, 600);
const st = () => p.evaluate(() => { const t = document.querySelector('#columns textarea'); if (!t) return 'no editor'; const c = t.closest('.column'); return `col ${c.dataset.index} left ${Math.round(c.getBoundingClientRect().left)}`; });
// edit in column 0, then scroll far right, then undo
const l = await p.locator('#columns .column-line').nth(3).boundingBox(); await p.mouse.click(l.x + 5, l.y + 5); await p.keyboard.press('End'); await p.keyboard.type(' EDIT');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.evaluate(() => { document.getElementById('reader').scrollLeft += 2500; }); await p.waitForTimeout(200);
await p.keyboard.press('Control+z'); await p.waitForTimeout(900);
console.log('text undo offscreen ->', await st());
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.evaluate(() => { document.getElementById('reader').scrollLeft += 2500; }); await p.waitForTimeout(200);
await p.keyboard.press('Control+y'); await p.waitForTimeout(900);
console.log('text redo offscreen ->', await st());
// editor-native undo: type in col 0, scroll away while editing, ctrl+z
await p.keyboard.type(' MORE'); await p.evaluate(() => { document.getElementById('reader').scrollLeft += 2500; }); await p.waitForTimeout(200);
await p.keyboard.press('Control+z'); await p.waitForTimeout(900);
console.log('editor undo offscreen ->', await st());
// on-screen undo shouldn't move
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
const l2 = await p.locator('#columns .column').nth(1).locator('.column-line').nth(2).boundingBox(); await p.mouse.click(l2.x + 5, l2.y + 5); await p.keyboard.type('X'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
const before = await p.evaluate(() => document.getElementById('reader').scrollLeft);
await p.keyboard.press('Control+z'); await p.waitForTimeout(900);
console.log('on-screen undo moved?', (await p.evaluate(() => document.getElementById('reader').scrollLeft)) !== before, await st());
console.log('errors', errs); await b.close();
