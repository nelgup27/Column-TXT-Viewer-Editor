import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from('a\nb') }); await p.waitForTimeout(400);
const pop = () => p.evaluate(() => { const el = document.getElementById('popover'); return el.hidden ? 'none' : el.textContent.trim().slice(0, 30); });
const save = () => p.evaluate(() => !document.getElementById('save-menu').hidden);
const close = async () => { await p.keyboard.press('Escape'); await p.mouse.click(700, 600); await p.waitForTimeout(150); };
const show = async () => { await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(400); }; await show();
for (const sel of ['#clean-view', '#scan-headers', '#width', '#font-family', '#larger', '#save']) {
  const el = p.locator(sel); if (!(await el.isVisible())) { console.log(sel, 'not visible'); continue; }
  await el.click({ button: 'right' }); await p.waitForTimeout(200);
  console.log(sel, 'popover:', await pop(), 'saveMenu:', await save()); await close();
  await show();
}
await show();
// empty space on the bar: rightmost point of header
const h = await p.locator('header').boundingBox();
const empty = await p.evaluate(({x,y,w,hh}) => { for (let X = x + w - 5; X > x; X -= 10) { const e = document.elementFromPoint(X, y + hh/2); if (e && e.tagName === 'HEADER') return X; } return null; }, { x: h.x, y: h.y, w: h.width, hh: h.height });
await p.mouse.click(empty, h.y + h.height / 2, { button: 'right' }); await p.waitForTimeout(200);
console.log('empty space popover:', await pop());
console.log('errors', errs); await b.close();
