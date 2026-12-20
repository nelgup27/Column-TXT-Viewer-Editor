import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const text of ['{fill:-} Chapter {n} {fill:-}', '{fill:-:10} Chapter {n} {fill:-:10}', 'Chapter {n}', '# Heading', '{fill:─} Heading {fill:─}']) for (const how of ['menu', 'alt', 'dialog']) {
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(t => { localStorage.clear(); localStorage.setItem('column-txt-insert-headers', JSON.stringify([{id:'a',text:t}])); localStorage.setItem('column-txt-insert-header','a'); }, text);
await p.reload();
await p.keyboard.press('Control+n'); await p.waitForTimeout(400);
const cl = await p.locator('#columns .column-line').first().boundingBox(); await p.mouse.click(cl.x + 5, cl.y + 5);
await p.keyboard.type('first line'); 
if (how === 'alt') { await p.keyboard.press('Alt+Enter'); }
else {
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.mouse.move(600, 600);
  const l0 = await p.locator('#columns .column-line').first().boundingBox();
  await p.mouse.click(l0.x + 20, l0.y + 5, { button: 'right' }); await p.waitForTimeout(300);
  if (how === 'menu') await p.click('#context-menu [data-action="insert-header"]');
  else { await p.click('#context-menu [data-action="header-settings"]'); await p.waitForTimeout(300); await p.click('[data-ih="insert"]'); }
}
await p.waitForTimeout(500);
const r = await p.evaluate(() => { const t = document.querySelector('#columns textarea'); if (!t) return 'no editor, focus=' + document.activeElement.tagName; return JSON.stringify(t.value.slice(0, t.selectionStart).split('\n').length) + ' sel=' + JSON.stringify(t.value.slice(t.selectionStart, t.selectionEnd)) + ' val=' + JSON.stringify(t.value.slice(0, 80)); });
console.log(text, how, r, errs.join(';'));
await p.close();
}
await b.close();
