import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { spawn } from 'child_process';
const srv = spawn('python3', ['/tmp/src2/x/column_txt_reader_pwa/server.py', '8799'], { env: { ...process.env, CTR_RECENT_FILE: '/tmp/rx/recent.json' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1500));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1400, height: 900 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e)));
await p.route('**/api/ping', async r => { const res = await r.fetch(); const j = await res.json(); j.dialogs = true; await r.fulfill({ response: res, json: j }); });
await p.goto('http://127.0.0.1:8799/'); await p.waitForTimeout(1200);
// right-click anywhere: default prevented?
const dp = await p.evaluate(() => { const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 500 }); document.elementFromPoint(700, 500).dispatchEvent(ev); return ev.defaultPrevented; });
console.log('start screen prevented', dp);
await p.click('#new-tab'); await p.waitForTimeout(300);
await p.hover('#tab-menu [data-action="recent"]'); await p.waitForTimeout(800);
const names = async () => p.$$eval('#recent-menu .recent-name', a => a.map(x => x.textContent));
console.log('menu', await p.$eval('#recent-menu', m => m.textContent));console.log('before', await names(), await p.$$eval('#recent-menu .recent-x', a => a.length));
await p.locator('#recent-menu button', { hasText: 'b.txt' }).locator('.recent-x').click(); await p.waitForTimeout(800);
console.log('after', await names(), 'menu open', await p.$eval('#recent-menu', m => !m.hidden), 'tabs', await p.$$eval('#tabs .tab', a => a.length));
console.log('file', (await import('fs')).readFileSync('/tmp/rx/recent.json', 'utf8').replace(/\s/g, ''));
await p.screenshot({ path: '/tmp/rx/shot.png' });
// open a file then right-click empty area outside text
await p.locator('#recent-menu button', { hasText: 'a.txt' }).click(); await p.waitForTimeout(1200);
const dp2 = await p.evaluate(() => { const r = []; for (const [x, y] of [[1300, 600], [700, 880], [10, 870]]) { const el = document.elementFromPoint(x, y); const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }); el.dispatchEvent(ev); r.push(el.id || el.className, ev.defaultPrevented); } return r; });
console.log('reader prevented', dp2);
console.log('errors', errs); await b.close(); srv.kill();
