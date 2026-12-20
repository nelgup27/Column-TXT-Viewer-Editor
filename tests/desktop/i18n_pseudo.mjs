import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const LANG = process.argv[2] || 'xx';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1600, height: 950 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.addInitScript(l => { try { localStorage.setItem('column-txt-lang', l); } catch (_) {} }, LANG);
await p.goto('file:///tmp/src2/x/column_txt_reader_pwa/index.html'); await p.waitForTimeout(600);
const leftovers = async (where) => p.evaluate(where => {
  const SKIP = '#columns, .tab-name, .recent-name, .recent-folder, .ih-text, .ih-add-name, .ih-type, .hd-name, .hd-detail, .ab-version, textarea, [data-no-i18n], script, style, kbd, .ab-name, #app-title, select option';
  const out = new Set();
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement; if (!el || el.closest(SKIP) || !vis(el)) continue;
    const v = n.nodeValue.trim(); if (!/[A-Za-z]{2}/.test(v) || v.includes('⟦')) continue;
    out.add(v.slice(0, 90));
  }
  for (const el of document.querySelectorAll('[title],[aria-label],[placeholder]')) {
    if (el.closest(SKIP)) continue;
    for (const a of ['title', 'aria-label', 'placeholder']) { const v = el.getAttribute(a); if (v && /[A-Za-z]{2}/.test(v) && !v.includes('⟦')) out.add('@' + a + ': ' + v.slice(0, 80)); }
  }
  return [...out];
}, where);
const report = async name => { const l = await leftovers(); console.log('== ' + name, l.length); for (const x of l) console.log('   ', JSON.stringify(x)); };
await report('start');
await p.screenshot({ path: `/tmp/i18n/${LANG}-start.png` });
await p.setInputFiles('#file', { name: 'Story.txt', mimeType: 'text/plain', buffer: Buffer.from('Chapter 1\n\nIt was a dark night.\nThe end of the line.\n'.repeat(30)) });
await p.waitForTimeout(800);
await p.mouse.move(600, 500); await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(400);
await report('reader');
await p.screenshot({ path: `/tmp/i18n/${LANG}-reader.png` });
const line = p.locator('#columns .column-line').nth(3); const bb = await line.boundingBox();
await p.mouse.click(bb.x + 40, bb.y + 8, { button: 'right' }); await p.waitForTimeout(300);
await report('context'); await p.screenshot({ path: `/tmp/i18n/${LANG}-context.png` });
await p.click('#context-menu [data-action="header-settings"]'); await p.waitForTimeout(400);
await report('headermenu'); await p.screenshot({ path: `/tmp/i18n/${LANG}-headers.png` });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.mouse.move(600, 500); await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(400);
await p.click('#app-settings'); await p.waitForTimeout(300);
await report('gear'); await p.screenshot({ path: `/tmp/i18n/${LANG}-gear.png` });
await p.click('#popover .pop-about'); await p.waitForTimeout(400);
await report('about'); await p.screenshot({ path: `/tmp/i18n/${LANG}-about.png` });
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
await p.click('#new-tab'); await p.waitForTimeout(300);
await report('tabmenu');
await p.keyboard.press('Escape'); await p.mouse.click(800, 600); await p.waitForTimeout(200);
await p.locator('.tab').first().click({ button: 'right' }); await p.waitForTimeout(300);
await report('tabctx'); await p.screenshot({ path: `/tmp/i18n/${LANG}-tabctx.png` });
await p.keyboard.press('Escape'); await p.mouse.click(800, 600); await p.waitForTimeout(200);
await p.keyboard.press('Control+f'); await p.waitForTimeout(300); await p.keyboard.type('dark'); await p.waitForTimeout(300);
await report('find');
await p.keyboard.press('Escape');
await p.mouse.move(600, 500); await p.mouse.move(600, 18); await p.mouse.move(610, 20); await p.waitForTimeout(400);
await p.click('#scan-headers'); await p.waitForTimeout(400);
await report('autobreak'); await p.screenshot({ path: `/tmp/i18n/${LANG}-autobreak.png` });
console.log('errors', errs); await b.close();
