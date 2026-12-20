import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
const line = () => p.evaluate(() => Math.round(document.querySelector('#columns .column .resize-handle').getBoundingClientRect().left));
console.log('default new file line', await line());
// open top bar popover
await p.mouse.move(600, 500); await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(400);
const hb = await p.locator('header').boundingBox();
await p.click('#app-settings'); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/tests/jumppos.png' });
console.log('popover titles', await p.evaluate(() => [...document.querySelectorAll('#popover .pop-title')].map(t => t.textContent)), await p.inputValue('#jump-pos'));
await p.evaluate(() => { const s = document.getElementById('jump-pos'); s.value = '50'; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
await p.keyboard.press('Escape'); await p.mouse.move(600, 600);
await p.reload(); await p.waitForTimeout(300);
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
console.log('after reload, 50% new file line', await line(), 'expect', 644);

console.log('errors', errs); await b.close();
