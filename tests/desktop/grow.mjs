import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => document.getElementById('new').click()); await p.waitForTimeout(400);
const w = () => p.$eval('.column:not(.collapsed)', c => Math.round(c.getBoundingClientRect().width));
const c = await p.locator('.column:not(.collapsed)').first().boundingBox(); await p.mouse.click(c.x + 10, c.y + 10); await p.waitForTimeout(200);
console.log('editing', await p.evaluate(() => !!document.querySelector('.column-editor')), 'start width', await w());
const ws = [];
for (const chunk of ['Hello there ', 'this line keeps ', 'getting longer and ', 'longer and longer ', 'until it reaches ', 'the max column width ', 'and stops growing ', 'at that point.']) { await p.keyboard.type(chunk); ws.push(await w()); }
console.log('widths while typing', ws, 'max', await p.$eval('#width', e => e.value));
console.log('editor still focused', await p.evaluate(() => document.activeElement && document.activeElement.className));
await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('after finish', await w());
console.log('errors', errs); await b.close();
