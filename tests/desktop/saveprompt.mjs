import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await b.newContext({ viewport: { width: 1400, height: 836 }, acceptDownloads: true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('native dialog: ' + d.message()); d.dismiss(); });
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html');
for (const n of ['a', 'b', 'c']) { await p.setInputFiles('#file', { name: n + '.txt', mimeType: 'text/plain', buffer: Buffer.from(n + ' line one\nline two') }); await p.waitForTimeout(300); }
const edit = async () => { const l = await p.locator('.column-line').first().boundingBox(); await p.mouse.click(l.x + 5, l.y + 5); await p.keyboard.type('X'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); };
const tabs = () => p.$$eval('.tab', ts => ts.map(t => t.textContent.trim()));
const prompt = () => p.evaluate(() => !document.getElementById('save-prompt').hidden && document.getElementById('sp-text').textContent);
const closeActive = async () => { await p.locator('.tab.active .tab-close, .tab.active button').first().click(); await p.waitForTimeout(200); };
await edit(); console.log('tabs', await tabs());
await closeActive(); console.log('prompt:', await prompt());
await p.click('[data-sp="cancel"]'); await p.waitForTimeout(200); console.log('after cancel tabs', await tabs(), 'prompt', await prompt());
await closeActive(); await p.keyboard.press('Escape'); await p.waitForTimeout(200); console.log('after Esc tabs', (await tabs()).length);
await closeActive(); await p.click('[data-sp="discard"]'); await p.waitForTimeout(300); console.log('after discard tabs', await tabs());
await edit(); const dl = p.waitForEvent('download', { timeout: 3000 }).catch(() => null);
await closeActive(); await p.click('[data-sp="save"]'); const d = await dl; await p.waitForTimeout(400);
console.log('save: downloaded', d && d.suggestedFilename(), 'tabs', await tabs());
// window close path
await edit(); const r = p.evaluate(() => window.columnTxtConfirmClose()); await p.waitForTimeout(200); console.log('window close prompt', await prompt()); await p.click('[data-sp="cancel"]'); console.log('window close result after cancel', await r);
const r2 = p.evaluate(() => window.columnTxtConfirmClose()); await p.waitForTimeout(200); await p.click('[data-sp="discard"]'); console.log('after discard', await r2);
// clean tab closes with no prompt
await closeActive(); console.log('clean close prompt', await prompt(), 'tabs', await tabs());
console.log('errors', errs); await b.close();
