import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 }, deviceScaleFactor: 3 })).newPage();
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html'); await p.waitForTimeout(400);
for (const n of [0, 1]) {
  if (n) await p.$eval('#word-wrap', b => b.click());
  await p.waitForTimeout(200);
  const r = await p.locator('#word-wrap').boundingBox();
  await p.screenshot({ path: `/tmp/tests/ww${n}.png`, clip: { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 } });
}
await b.close();
