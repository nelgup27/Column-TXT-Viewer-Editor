import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => { localStorage.setItem('column-txt-insert-headers', JSON.stringify([{id:'a',text:'Chapter {n}'}])); localStorage.setItem('column-txt-insert-header','a'); });
await p.reload();
const src = () => p.evaluate(() => { const ls = [...document.querySelectorAll('#columns > .column:not(.collapsed) .column-line')].map(l => l.textContent); return ls.join(' | '); });
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from('Alpha.\nBeta.\nGamma.') }); await p.waitForTimeout(400);
console.log('menu label', await p.$eval('#context-menu [data-action="insert-header"] .mlabel', e => e.textContent));
const rc = async n => { const r = await p.locator('#columns .column-line', { hasText: n }).first().boundingBox(); await p.mouse.click(r.x + 5, r.y + 5, { button: 'right' }); await p.waitForTimeout(200); await p.click('#context-menu [data-action="insert-header"]'); await p.waitForTimeout(300); const sel = await p.evaluate(() => { const t = document.activeElement; return t.value ? t.value.slice(t.selectionStart, t.selectionEnd) + '@' + t.selectionStart : '' }); await p.keyboard.press('Escape'); await p.waitForTimeout(200); return sel; };
console.log('rc Alpha', await rc('Alpha'), '=>', await src());
console.log('rc Gamma (last)', await rc('Gamma'), '=>', await src());
// Alt+Enter while editing Beta, caret mid-line
const r = await p.locator('#columns .column-line', { hasText: 'Beta' }).first().boundingBox(); await p.mouse.click(r.x + 15, r.y + 5); await p.waitForTimeout(300);
await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(300); await p.keyboard.type('Mid'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
console.log('alt+enter on Beta =>', await src());
console.log('errors', errs); await b.close();
