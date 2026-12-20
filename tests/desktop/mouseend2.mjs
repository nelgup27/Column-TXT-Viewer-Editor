import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const mode of ['editing', 'plain']) for (const where of (mode === 'plain' ? ['end'] : ['end', 'beyond'])) {
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
const cl = await p.locator('#columns .column-line').first().boundingBox(); await p.mouse.click(cl.x + 5, cl.y + 5);
await p.keyboard.type('fdsbsbbbfdbsfbdfbdsfbdsfbdsfbdsfbsdfvdsbsdfbfdbsdfbfbsdfbfbdsfbdsfbdsfbdsfbdsfbdsfbdsbdfbdsfbsd');
await p.waitForTimeout(300);
if (mode === 'plain') { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
await p.mouse.move(600, 600);
let x, y;
if (mode === 'plain') { const rows = p.locator('#columns .column-line'); const bb = await rows.nth(1).boundingBox(); x = where === 'end' ? bb.x + bb.width - 2 : bb.x + bb.width + 60; y = bb.y + 10; }
else { const ta = await p.locator('#columns textarea').boundingBox(); x = ta.x + (where === 'end' ? 330 : 500); y = ta.y + 29.7 * 1.5; }
await p.mouse.click(x, y, { button: 'right' }); await p.waitForTimeout(300);
const dis = await p.evaluate(() => document.querySelector('#context-menu [data-action="break"]').disabled);
if (!dis) { await p.click('#context-menu [data-action="break"]'); await p.waitForTimeout(500); }
await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log(mode, where, 'disabled', dis, await p.textContent('#status'), await p.evaluate(() => [...document.querySelectorAll('#columns .column:not(.collapsed)')].map(c => [...c.querySelectorAll('.column-line')].map(l => l.textContent).join('|'))), errs.join(';'));
await p.close();
}
await b.close();
