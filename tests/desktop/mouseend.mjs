import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const [name, txt, act] of [['end-of-line here', 'One\nTwo\nThree', 'break'], ['trailing nl here', 'One\nTwo\nThree\n', 'break'], ['break-line on last', 'One\nTwo\nThree', 'break-line']]) {
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(txt) });
await p.waitForTimeout(500); await p.mouse.move(600, 600);
const rows = p.locator('#columns .column-line'); const n = await rows.count();
const idx = txt.endsWith('\n') ? n - 1 : n - 1;
const bb = await rows.nth(idx).boundingBox();
const x = act === 'break' ? bb.x + bb.width - 3 : bb.x + 10;
await p.mouse.click(x, bb.y + 8, { button: 'right' }); await p.waitForTimeout(300);
const dis = await p.evaluate(a => document.querySelector(`#context-menu [data-action="${a}"]`).disabled, act);
if (!dis) { await p.click(`#context-menu [data-action="${act}"]`); await p.waitForTimeout(500); await p.keyboard.type('Typed'); }
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
console.log(name, 'disabled', dis, await p.evaluate(() => [...document.querySelectorAll('#columns .column:not(.collapsed)')].map(c => [...c.querySelectorAll('.column-line')].map(l => l.textContent).join('|'))), await p.textContent('#status'), errs.join(';'));
await p.close();
}
await b.close();
