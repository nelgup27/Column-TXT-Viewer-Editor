import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const paras = [
 'Long plain-text files are easier to read when they flow into columns, like the pages of a book laid side by side. Instead of one tall strip of text that you scroll down forever, the text runs to the bottom of the window and continues in the next column.',
 'Every column can be resized by dragging its edge. A small reset button appears on any column you have resized, and holding it resets all of them at once.',
 'Word wrap can be turned on or off for the whole file or for a single column. With wrap off, long lines end in an ellipsis so the layout stays tidy.',
 'Click anywhere to place the cursor and start typing. Changes re-flow the columns as soon as you finish, and Ctrl+S saves straight back to the same file.',
 'Right-click inside the text to start a new column at that line. Column breaks are remembered for each file without changing the file itself.',
 'Scroll sideways with the mouse wheel or the touchpad. Pinch or Ctrl+wheel changes the font size. Open several files at once and switch between them with tabs.',
];
let text = 'Column TXT Viewer & Editor\n==========================\n\n';
for (let i = 0; i < 6; i++) { text += `Chapter ${i + 1}\n\n`; for (let k = 0; k < 4; k++) text += paras[(i + k) % paras.length] + '\n\n'; }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', ignoreDefaultArgs: ['--hide-scrollbars'] });
for (const [n, setup] of [[1, false], [2, true]]) {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  await page.goto('http://127.0.0.1:8790/'); await page.waitForTimeout(600);
  await page.evaluate(async ([text, n]) => {
    const root = await navigator.storage.getDirectory();
    const h = await root.getFileHandle(n === 1 ? 'Reading notes.txt' : 'Story draft.md', { create: true });
    const w = await h.createWritable(); await w.write(text); await w.close();
    window.showOpenFilePicker = async () => [h];
  }, [text, n]);
  await page.$eval('#open', b => b.click()); await page.waitForTimeout(600);
  await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); };
    set('width', 400); set('font', 15); set('gap', 40);
  });
  await page.$eval('#word-wrap', b => b.click());
  await page.waitForTimeout(600);
  if (setup) {
    const box = await page.locator('#columns .column').nth(1).boundingBox();
    await page.mouse.click(box.x + 60, box.y + 120); await page.waitForTimeout(300);
    await page.mouse.move(600, 18); await page.mouse.move(610, 20); await page.waitForTimeout(700);
  }
  await page.screenshot({ path: `/tmp/store/app/screenshots/wide-${n}.png` });
}
await browser.close();
