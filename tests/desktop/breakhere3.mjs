import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1288, height: 717 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(Array.from({length: 12}, (_, i) => 'Line number ' + i + ' ' + 'alpha beta gamma delta '.repeat(5)).join('\n')) });
await p.waitForTimeout(500); await p.mouse.move(600, 600);
const dump = () => p.evaluate(() => [...document.querySelectorAll('#columns .column')].map(c => [...c.querySelectorAll('.column-line')].map(l => l.textContent).slice(0, 3).join('|')));
for (const mode of ['plain', 'editing']) {
  const l = await p.locator('#columns .column-line').nth(mode === 'plain' ? 4 : 13).boundingBox();
  const rowText = await p.locator('#columns .column-line').nth(mode === 'plain' ? 4 : 13).textContent();
  if (mode === 'editing') { await p.mouse.click(l.x + 5, l.y + 5); await p.waitForTimeout(200); }
  await p.mouse.click(l.x + 190, l.y + 10, { button: 'right' }); await p.waitForTimeout(300);
  await p.click('#context-menu [data-action="break"]'); await p.waitForTimeout(500);
  console.log(mode, 'clicked row text', JSON.stringify(rowText), await dump());
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.mouse.move(600, 600);
}
console.log('errors', errs); await b.close();
