import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const lines = []; for (let i = 0; i < 20; i++) lines.push(`Line ${i+1} ` + 'word '.repeat(40)); for (let i = 0; i < 30; i++) lines.push(''); for (let i = 0; i < 10; i++) lines.push('After ' + i);
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n')) });
await p.waitForTimeout(500);
const row = p.locator('#columns .column-line', { hasText: 'After 0' }); const rb = await row.boundingBox();
await p.mouse.click(rb.x + 5, rb.y + 5, { button: 'right' }); await p.waitForTimeout(200);
console.log("rb", rb, await p.evaluate(() => [document.getElementById("context-menu").hidden, document.getElementById("reader").hidden])); process.exit(0);
const dump = () => p.$$eval('#columns > .column', cs => cs.map(c => `${c.className} tools=[${[...c.querySelectorAll('.column-tool')].map(t=>t.className.split(' ')[1]).join(',')}] brk=${c.querySelectorAll('.break-line').length}`));
console.log(await dump());
for (let k = 0; k < 2; k++) { const w = p.locator('.column:not(.collapsed) .wrap-column-button').first(); await w.evaluate(e => e.click()); await p.waitForTimeout(400); console.log('wrap toggle', k, await dump()); }
console.log('dashed cols', await p.$$eval('.column.break-after', x => x.length), 'remove btns', await p.$$eval('.remove-break-button', x => x.length));
console.log('errors', errs); await b.close();
