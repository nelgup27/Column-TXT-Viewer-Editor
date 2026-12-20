import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 2 })).newPage();
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.setInputFiles('#file', { name: 'f.txt', mimeType: 'text/plain', buffer: Buffer.from('hello\nworld') });
await p.waitForTimeout(400);
await p.evaluate(() => { document.querySelector('#columns').textContent; });
await p.keyboard.type('x'); // make dirty? no-op
await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(600);
await p.screenshot({ path: '/tmp/tests/bar.png', clip: { x: 0, y: 36, width: 520, height: 66 } });
await b.close();
