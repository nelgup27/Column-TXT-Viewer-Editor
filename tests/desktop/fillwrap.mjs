import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 1.5 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const H = [{id:'d',text:'{fill:-}'},{id:'w1',text:'Heading\n{fill:=}'},{id:'w2',text:'{fill:═}\nHeading\n{fill:═}'},{id:'w3',text:'{fill:─} Heading {fill:─}'},{id:'w4',text:'{fill:-} Chapter {n} {fill:-}'},{id:'w5',text:'{fill:*}'}];
await p.evaluate(H => { localStorage.clear(); localStorage.setItem('column-txt-insert-headers', JSON.stringify(H)); }, H);
await p.reload();
for (const fam of ['consolas', null]) {
const body = Array.from({length: 14}, (_, i) => `Line ${i} with some ordinary words to give the column a typical reading width here and more words.`).join('\n');
await p.setInputFiles('#file', { name: `f${fam}.txt`, mimeType: 'text/plain', buffer: Buffer.from(body) }); await p.waitForTimeout(400);
console.log('wrap', await p.$eval('#word-wrap', e => e.getAttribute('aria-pressed')));
const add = async (n, id) => { await p.evaluate(id => localStorage.setItem('column-txt-insert-header', id), id); await p.mouse.move(600, 600); await p.waitForTimeout(300); const r = await p.locator('#columns .column-line', { hasText: n }).first().boundingBox(); await p.mouse.click(r.x + 5, r.y + 5, { button: 'right' }); await p.waitForTimeout(200); await p.click('#context-menu [data-action="insert-header"]'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
for (const [n, id] of [['Line 1 ', 'd'], ['Line 3 ', 'w1'], ['Line 5 ', 'w2'], ['Line 7 ', 'w3'], ['Line 9 ', 'w4'], ['Line 11 ', 'w5']]) await add(n, id);
const rows = await p.$$eval('#columns > .column:not(.collapsed) .column-line', ls => ls.map(l => ({ t: l.textContent, w: l.classList.contains('wrapped') || l.classList.contains('continued') })));
const bad = rows.filter((r, i) => /^[=═─*\-]{1,3}$|^[=═─*\-]{1,3}\s*$/.test(r.t.trim()) );
console.log('fill rows', rows.filter(r => /[=═─*\-]{6}/.test(r.t)).map(r => r.t.length), 'stray short rows', bad.length);
// switch wrap off and check no cut
await p.$eval('#word-wrap', e => e.click()); await p.waitForTimeout(300);
console.log('wrap off cut fill lines', await p.$$eval('#columns .column-line.cut', ls => ls.filter(l => /[=═─*\-]{6}/.test(l.textContent)).length));
}
console.log('errors', errs); await b.close();
