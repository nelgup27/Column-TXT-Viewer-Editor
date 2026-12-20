import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const sample = `Column TXT Viewer & Editor

Long plain-text files are easier to read when they flow into columns, like the pages of a book laid side by side. Instead of one tall strip of text that you scroll down forever, the text runs top to bottom and then continues in the next column to the right.

` + Array.from({length: 40}, (_, i) => `Section ${i + 1}\n\nThis is paragraph ${i + 1} of the sample. Each column keeps its own width, which you can drag to resize, and its own word wrap setting. Scroll sideways with the mouse wheel or touchpad to move through the file, and click anywhere to start typing.\n`).join('\n');
const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', ignoreDefaultArgs: ['--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
const errors = [], apiCalls = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => { if (r.url().includes('/api/')) apiCalls.push(r.url()); });
await page.goto('http://127.0.0.1:8790/');
await page.waitForTimeout(800);
// Open through a stand-in for the Windows file picker (an OPFS file handle, writable like a real one).
await page.evaluate(async (text) => {
  const root = await navigator.storage.getDirectory();
  const h = await root.getFileHandle('sample.txt', { create: true });
  const w = await h.createWritable(); await w.write(text); await w.close();
  window.showOpenFilePicker = async () => [h];
  window.__h = h;
}, sample);
await page.$eval('#open', b => b.click());
await page.waitForTimeout(800);
const cols = await page.$$eval('#columns .column', c => c.length).catch(() => 0);
console.log('columns', cols);
if (cols < 2) fail('text did not flow into columns');
// Edit: click into the first column, type, save in place.
const box = await page.locator('#columns .column').first().boundingBox();
await page.mouse.click(box.x + 40, box.y + 12);
await page.waitForTimeout(300);
await page.keyboard.press('Home');
await page.keyboard.type('EDITED ');
await page.waitForTimeout(200);
await page.screenshot({ path: '/tmp/store/shot-edit.png' });
await page.keyboard.press('Escape');
await page.keyboard.press('Control+s');
await page.waitForTimeout(800);
const saved = await page.evaluate(async () => (await (await window.__h.getFile()).text()).slice(0, 60));
console.log('saved file starts:', JSON.stringify(saved));
if (!saved.includes('EDITED')) fail('save in place did not write the file');
console.log('status:', await page.$eval('#status', e => e.textContent));
// Tab menu: no "Open with another app" item.
await page.locator('#tabs > *').first().click({ button: 'right' });
await page.waitForTimeout(200);
const ow = await page.$eval('[data-action="open-with"]', e => getComputedStyle(e).display);
console.log('open-with display', ow); if (ow !== 'none') fail('Open with item visible');
await page.keyboard.press('Escape');
const fa = await page.$eval('#file-access', e => e.hidden); if (!fa) fail('file access button shown');
// Manifest + service worker
const man = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
console.log('file_handlers', !!man.file_handlers, 'screenshots', man.screenshots.length);
const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
console.log('sw registered', sw); if (!sw) fail('no service worker');
console.log('launchQueue', await page.evaluate(() => 'launchQueue' in window));
if (apiCalls.length) fail('API calls: ' + apiCalls.join(', '));
if (errors.length) fail('errors: ' + errors.join(' | '));
await browser.close();
console.log(process.exitCode ? 'FAILED' : 'ALL OK');
