import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 500 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
// Short reader height so columns overflow; use explicit breaks around blank stretches.
const lines = ['One a.','One b.','','','','','','','','','','','','','','','','','','','','','','','','','','','','','Two a.','Two b.'];
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n')) }); await p.waitForTimeout(500);
console.log(await p.$$eval('#columns > .column', cs => cs.map(c => (c.classList.contains('collapsed') ? 'H' : 'V') + c.dataset.index + (c.querySelector(':scope > .hidden-columns') ? ' tag=' + c.querySelector(':scope > .hidden-columns').textContent : ''))));
await p.screenshot({ path: '/tmp/tests/hiddencol.png' });
console.log('errors', errs); await b.close();
