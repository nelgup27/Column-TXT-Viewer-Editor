import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.setInputFiles('#file', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a\nb') }); await p.waitForTimeout(400);
await p.setInputFiles('#file', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('c\nd') }); await p.waitForTimeout(400);
const items = () => p.$$eval('#tab-context button', bs => bs.filter(b => !b.hidden && getComputedStyle(b).display !== 'none').map(b => b.textContent.trim() + (b.disabled ? ' [grey]' : '')));
const tabs = p.locator('.tab'); console.log('tabs', await tabs.count());
for (let i = 0; i < 2; i++) { const t = await tabs.nth(i).boundingBox(); await p.mouse.click(t.x + 20, t.y + 10, { button: 'right' }); await p.waitForTimeout(200);
  console.log('tab', i, 'active?', await tabs.nth(i).evaluate(e => e.classList.contains('active')), await items()); await p.keyboard.press('Escape'); await p.mouse.click(700, 600); await p.waitForTimeout(200); }
console.log('errors', errs); await b.close();
