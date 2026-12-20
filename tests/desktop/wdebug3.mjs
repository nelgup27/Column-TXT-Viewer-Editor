import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 3 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const text = Array.from({ length: 3000 }, (_, i) => `Line ${i + 1} text`).join('\n');
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
await p.waitForTimeout(500); await p.mouse.move(700, 400);
await p.keyboard.press('Control+Alt+w');
await p.mouse.wheel(0, 100); await p.waitForTimeout(300); for (const d of [4, 9, 15]) { await p.mouse.wheel(0, d); await p.waitForTimeout(16); }
await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/tests/wdebug3.png', clip: { x: 900, y: 600, width: 500, height: 200 } });
console.log('errors', errs); await b.close();
