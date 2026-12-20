import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const h of [836, 1100]) {
const p = await (await b.newContext({ viewport: { width: 1400, height: h } })).newPage();
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html'); await p.waitForTimeout(300);
const r = await p.evaluate(() => { const em = document.getElementById('empty'); const e = { top: em.firstElementChild.getBoundingClientRect().top, bottom: em.lastElementChild.getBoundingClientRect().bottom }, t = document.getElementById('tabbar').getBoundingClientRect(), f = document.querySelector('footer').getBoundingClientRect(); return { top: Math.round(e.top - t.bottom), bottom: Math.round(f.top - e.bottom), tabB: t.bottom, footT: f.top }; });
console.log(h, r);
await p.screenshot({ path: `/tmp/tests/emptyc${h}.png` });
}
await b.close();
