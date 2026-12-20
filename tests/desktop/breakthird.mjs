import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('column-txt-insert-headers', JSON.stringify([{id:'w4',text:'Chapter {n}'}])); });
await p.reload();
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
const cl = await p.locator('#columns .column-line').first().boundingBox(); await p.mouse.click(cl.x + 5, cl.y + 5);
await p.evaluate(() => { const t = document.querySelector('#columns textarea'); t.value = Array.from({length: 120}, (_, i) => 'Line number ' + i + ' with some words').join('\n'); t.dispatchEvent(new Event('input', {bubbles: true})); });
await p.keyboard.press('Escape'); await p.waitForTimeout(900); await p.evaluate(() => { const r = document.getElementById('reader'); r.scrollLeft += document.querySelector('#columns .column').getBoundingClientRect().left - 18; }); await p.waitForTimeout(200); await p.mouse.move(600, 600);
const pos = () => p.evaluate(() => [...document.querySelectorAll('#columns .column')].map(c => Math.round(c.getBoundingClientRect().left)));
console.log('start cols', await pos(), 'third', Math.round(1288 / 3));
const rc = async (sel, i, action) => { const el = p.locator('#columns .column-line').nth(i); const bb = await el.boundingBox(); await p.mouse.click(bb.x + 20, bb.y + 5, { button: 'right' }); await p.waitForTimeout(300); await p.click(`#context-menu [data-action="${action}"]`); await p.waitForTimeout(900); };
await rc(null, 8, 'break-line');
console.log('after break-line', await pos());
await p.keyboard.press('Escape');
// break in second column's middle
const n1 = await p.evaluate(() => { const c = document.querySelectorAll('#columns .column')[1]; return [...document.querySelectorAll('#columns .column-line')].indexOf(c.querySelectorAll('.column-line')[5]); });
{ const el = p.locator('#columns .column-line').nth(n1); const bb = await el.boundingBox(); await p.mouse.click(bb.x + 20, bb.y + 5, { button: 'right' }); await p.waitForTimeout(300); await p.click('#context-menu [data-action="break"]');
  const samp = []; for (let i = 0; i < 8; i++) { samp.push(await p.evaluate(() => Math.round(document.getElementById('reader').scrollLeft))); await p.waitForTimeout(60); } console.log('glide samples', samp.join(' ')); await p.waitForTimeout(600); }
console.log('after break here', await pos());
// Alt+Enter in editor
const c2 = await p.locator('#columns .column').nth(2).locator('.column-line').nth(4).boundingBox();
await p.mouse.click(c2.x + 5, c2.y + 5); await p.waitForTimeout(200); await p.keyboard.press('Control+Enter'); await p.waitForTimeout(900);
console.log('after ctrl+enter', await pos(), await p.evaluate(() => Math.round(document.querySelector('#columns .column.editing, #columns .column:has(textarea)')?.getBoundingClientRect().left)));
await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.mouse.move(600, 600);
// hold Add header = break + add
const c3 = await p.locator('#columns .column').nth(4).locator('.column-line').nth(6).boundingBox();
await p.mouse.click(c3.x + 20, c3.y + 5, { button: 'right' }); await p.waitForTimeout(300);
const ah = await p.locator('#context-menu [data-action="insert-header"]').boundingBox();
await p.mouse.move(ah.x + 20, ah.y + 5); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(1000);
console.log('after hold add header', await pos(), await p.evaluate(() => Math.round(document.querySelector('#columns .column:has(textarea)')?.getBoundingClientRect().left)));
await p.screenshot({ path: '/tmp/tests/breakthird.png' });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
const c4 = await p.locator('#columns .column').nth(5).locator('.column-line').nth(6).boundingBox();
await p.mouse.click(c4.x + 5, c4.y + 5); await p.waitForTimeout(200); await p.keyboard.press('Control+Alt+Enter'); await p.waitForTimeout(1000);
console.log('after ctrl+alt+enter', await pos(), await p.evaluate(() => Math.round(document.querySelector('#columns .column:has(textarea)')?.getBoundingClientRect().left)));
console.log('errors', errs); await b.close();
