import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('column-txt-insert-headers', JSON.stringify([{id:'a',text:'{fill:-} Chapter {n} {fill:-}'}])); localStorage.setItem('column-txt-insert-header','a'); }); await p.reload();
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(Array.from({length: 19}, (_, i) => 'Line number ' + i).join('\n')) });
await p.waitForTimeout(500); await p.mouse.move(600, 600);
const st = () => p.evaluate(() => { const t = document.querySelector('#columns textarea'); if (!t) return 'no editor, focus ' + document.activeElement.tagName; const c = t.closest('.column'); const before = t.value.slice(0, t.selectionStart).split('\n'); return `col ${c.dataset.index} line ${before.length} ch ${before[before.length - 1].length} left ${Math.round(c.getBoundingClientRect().left)} focus ${document.activeElement.tagName}`; });
// edit line 5: add text
const l = await p.locator('#columns .column-line').nth(5).boundingBox(); await p.mouse.click(l.x + 5, l.y + 5); await p.waitForTimeout(200); await p.keyboard.press('End'); await p.keyboard.type(' EXTRA');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
console.log('after undo (not editing)', await st(), await p.textContent('#status'));
await p.keyboard.press('Control+y'); await p.waitForTimeout(400);
console.log('after redo', await st(), JSON.stringify(await p.evaluate(() => document.querySelector('#columns textarea')?.value.split('\n')[5])));
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// header at last line (19 lines, col holds 20) -> spills
await p.mouse.move(600, 600);
const last = await p.locator('#columns .column-line').nth(18).boundingBox();
await p.mouse.click(last.x + 20, last.y + 5, { button: 'right' }); await p.waitForTimeout(300);
await p.click('#context-menu [data-action="insert-header"]'); await p.waitForTimeout(900);
console.log('after header at bottom', await st(), 'cols', await p.evaluate(() => document.querySelectorAll('#columns .column:not(.collapsed)').length));
console.log('errors', errs); await b.close();
