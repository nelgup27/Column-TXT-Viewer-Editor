import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: Number(process.env.DSF||2) })).newPage();
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
await p.evaluate(() => { const m = document.getElementById('context-menu'); m.hidden = false; m.style.left = '20px'; m.style.top = '20px'; });
const box = await p.locator('#context-menu').boundingBox();
await p.screenshot({ path: '/tmp/tests/menu'+(process.env.DSF||2)+'.png', clip: { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 } });
await b.close();
