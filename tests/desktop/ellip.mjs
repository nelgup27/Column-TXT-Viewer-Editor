import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const lines = []; for (let i = 0; i < 40; i++) lines.push(i % 3 ? `Short ${i}` : `A long line ${i} ` + 'with many words '.repeat(8));
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n')) });
await p.waitForTimeout(500);
console.log('cut lines', await p.$$eval('.column-line.cut', x => x.length));
const c = await p.locator('.column').first().boundingBox();
await p.screenshot({ path: '/tmp/tests/ellip.png', clip: { x: c.x + c.width - 260, y: 50, width: 300, height: 260 } });
// wrap on -> no cut
await p.locator('.wrap-column-button').first().evaluate(e => e.click()); await p.waitForTimeout(300);
console.log('cut lines in col 1 after wrap on', await p.$$eval('.column:first-child .column-line.cut', x => x.length));
console.log('errors', errs); await b.close();
