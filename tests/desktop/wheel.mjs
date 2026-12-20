import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1400, height: 836 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
const text = Array.from({ length: 3000 }, (_, i) => `Line ${i + 1} text`).join('\n');
await p.setInputFiles('#file', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
await p.waitForTimeout(500);
await p.mouse.move(700, 400);
await p.evaluate(() => { window.__ev = []; document.getElementById('reader').addEventListener('wheel', e => __ev.push([e.deltaY, e.wheelDeltaY, e.deltaMode]), true); });
const sl = () => p.evaluate(() => Math.round(document.getElementById('reader').scrollLeft));
let s0 = await sl();
await p.mouse.wheel(0, 100); const t = []; for (let i = 0; i < 6; i++) { await p.waitForTimeout(50); t.push(await sl() - s0); }
await p.waitForTimeout(2500); t.push(await sl() - s0);
console.log('one notch', await p.evaluate(() => __ev), 'travel over time', t);
s0 = await sl();
for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(30); }
await p.waitForTimeout(3500); console.log('5 quick notches travel', await sl() - s0);
// touchpad-like small deltas: 1:1
s0 = await sl(); await p.mouse.wheel(0, 7.5); await p.waitForTimeout(200); console.log('touchpad 7.5 ->', await sl() - s0);
// reverse
s0 = await sl(); await p.mouse.wheel(0, 100); await p.waitForTimeout(40); await p.mouse.wheel(0, -100); await p.waitForTimeout(3000); console.log('down then up net', await sl() - s0);
// touchpad stream with a big flick at the end: stays 1:1
s0 = await sl(); for (const d of [5, 12, 30, 60, 90]) { await p.mouse.wheel(0, d); await p.waitForTimeout(16); } await p.waitForTimeout(800); console.log('touchpad stream (expect ~197)', await sl() - s0);
// wheel with display scaling (125 per notch) after a pause
await p.waitForTimeout(400); s0 = await sl(); await p.mouse.wheel(0, 125); await p.waitForTimeout(3000); console.log('scaled notch', await sl() - s0);
// glide, then one opposite tick: stops where it is
await p.waitForTimeout(400); s0 = await sl(); await p.mouse.wheel(0, 100); await p.waitForTimeout(150); const mid = await sl() - s0; await p.mouse.wheel(0, -100); await p.waitForTimeout(40); const at = await sl() - s0; await p.waitForTimeout(1500); console.log('cancel: at tick', mid, 'just after', at, 'final', await sl() - s0);
await p.mouse.wheel(0, -100); await p.waitForTimeout(2500); console.log('next opposite tick glides', await sl() - s0);
console.log('errors', errs); await b.close();
