// Drives the real Tauri app (Linux build) through tauri-driver / WebKitWebDriver.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const APP = process.env.APP || 'desktop/src-tauri/target/release/ColumnTxtViewer'; // Linux build
const DIR = '/tmp/tests/e2e/files'; fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
const A = DIR + '/first file.txt', B = DIR + '/second.md';
fs.writeFileSync(A, 'Hello columns\n\n' + Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of the first file.`).join('\n'));
fs.writeFileSync(B, '# Second\n\nAnother file opened from a second start.\n');
const W = 'http://127.0.0.1:4444';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
const req = async (method, path, body) => {
  const r = await fetch(W + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); if (j.value && j.value.error) throw new Error(j.value.error + ': ' + j.value.message); return j.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const s = await req('POST', '/session', { capabilities: { alwaysMatch: { 'tauri:options': { application: APP, args: [A] } } } });
const sid = s.sessionId;
const js = (script, args = []) => req('POST', `/session/${sid}/execute/sync`, { script, args });
const jsAsync = (script, args = []) => req('POST', `/session/${sid}/execute/async`, { script, args });
try {
  await sleep(3000);
  let tabs = await js("return [...document.querySelectorAll('#tabs .tab, #tabs > *')].map(t => t.textContent.trim())");
  console.log('tabs', tabs);
  if (!tabs.some(t => t.includes('first file.txt'))) fail('file from the command line did not open');
  const cols = await js("return document.querySelectorAll('#columns .column').length"); console.log('columns', cols);
  if (cols < 2) fail('no columns');
  // Edit through the page's own state, as typing would, then Ctrl+S.
  const el = await req('POST', `/session/${sid}/element`, { using: 'css selector', value: '#columns .column' });
  const eid = Object.values(el)[0];
  await req('POST', `/session/${sid}/element/${eid}/click`, {});
  await sleep(400);
  await req('POST', `/session/${sid}/actions`, { actions: [{ type: 'key', id: 'k', actions: [
    { type: 'keyDown', value: '\uE011' }, { type: 'keyUp', value: '\uE011' }, // Home
    ...[...'EDITED '].flatMap(c => [{ type: 'keyDown', value: c }, { type: 'keyUp', value: c }]),
    { type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }, // Escape
    { type: 'keyDown', value: '\uE009' }, { type: 'keyDown', value: 's' }, { type: 'keyUp', value: 's' }, { type: 'keyUp', value: '\uE009' },
  ] }] });
  await sleep(1200);
  const disk = fs.readFileSync(A, 'utf8');
  console.log('disk starts', JSON.stringify(disk.slice(0, 30)));
  console.log('status', await js("return document.getElementById('status').textContent"));
  if (!disk.includes('EDITED')) fail('Ctrl+S did not save in place');
  const recent = await jsAsync("const done = arguments[arguments.length-1]; fetch('/api/recent', {method:'POST', headers:{'X-Column-Reader':'1'}}).then(r=>r.json()).then(done, e=>done(String(e)))");
  console.log('recent', JSON.stringify(recent));
  if (!recent.files || !recent.files.some(f => f.path === A)) fail('recent list missing the file');
  const bad = await jsAsync("const done = arguments[arguments.length-1]; fetch('/api/save?path=/tmp/evil.txt', {method:'POST', headers:{'X-Column-Reader':'1'}, body:'x'}).then(async r=>done(r.status), e=>done(String(e)))");
  console.log('save to unpicked path ->', bad); if (bad !== 403) fail('save allowed to an unpicked path');
  const clip = await jsAsync("const done = arguments[arguments.length-1]; navigator.clipboard.writeText('clip test 123').then(() => navigator.clipboard.readText()).then(done, e => done('ERR ' + e))");
  console.log('clipboard roundtrip', clip); if (clip !== 'clip test 123') fail('clipboard');
  const plat = await js("return [document.documentElement.className, document.body.classList.contains('tauri-frame'), getComputedStyle(document.getElementById('win-controls')).display, getComputedStyle(document.documentElement).getPropertyValue('--font-family'), document.body.innerText.includes('Explorer')]");
  console.log('linux page', JSON.stringify(plat));
  if (!plat[0].includes('plat-linux') || plat[1] || plat[2] !== 'none' || !plat[3].includes('DejaVu') || plat[4]) fail('linux page tweaks');
  const of = await jsAsync("const done = arguments[arguments.length-1]; fetch('/api/openfolder?path='+encodeURIComponent(arguments[0]), {method:'POST', headers:{'X-Column-Reader':'1'}}).then(async r=>done([r.status, await r.json()]), e=>done(String(e)))", [A]);
  console.log('openfolder', JSON.stringify(of)); if (of[0] !== 200) fail('openfolder');
  const ver = await js("return [...document.scripts].some(s => s.textContent.includes('-desktop'))"); console.log('desktop page', ver);
  await sleep(3000);
  const early = await js("return !!document.querySelector('.tab .tab-changed')"); console.log('warning after own save (expect false)', early); if (early) fail('own save flagged as outside change');
  // Another program changes the file: tab menu → Reload file from disk.
  fs.writeFileSync(A, 'CHANGED OUTSIDE\n' + fs.readFileSync(A, 'utf8'));
  await sleep(3500);
  const warn = await js("const w = document.querySelector('.tab .tab-changed'); return w ? w.title : null");
  console.log('warning icon:', warn); if (!warn) fail('no changed-outside warning');
  fs.writeFileSync('/tmp/tests/e2e/tab_warn.png', Buffer.from(await req('GET', `/session/${sid}/screenshot`), 'base64'));
  await js("document.querySelector('.tab .tab-changed').click()");
  await sleep(200);
  const visibleItems = await js("return [...document.querySelectorAll('#tab-context > *')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.textContent)");
  console.log('menu from icon:', visibleItems); if (visibleItems.length !== 1 || !/Reload/.test(visibleItems[0])) fail('icon menu');
  fs.writeFileSync('/tmp/tests/e2e/icon_menu.png', Buffer.from(await req('GET', `/session/${sid}/screenshot`), 'base64'));
  await sleep(200);
  console.log('reload enabled', await js("return !document.querySelector('[data-action=reload]').disabled"));
  await js("document.querySelector('[data-action=reload]').click()");
  await sleep(800);
  const firstText = await js("return document.querySelector('#columns .column').textContent.slice(0, 20)");
  console.log('after reload:', firstText, '|', await js("return document.getElementById('status').textContent"));
  if (!firstText.includes('CHANGED OUTSIDE')) fail('reload');
  await sleep(3000);
  const warn2 = await js("return !!document.querySelector('.tab .tab-changed')"); console.log('warning after reload', warn2); if (warn2) fail('warning stayed after reload');
  // Second start with another file: should open as a new tab in this window.
  const p2 = spawn(APP, [B], { stdio: 'ignore', env: process.env }); 
  await sleep(3000);
  tabs = await js("return [...document.querySelectorAll('#tabs > *')].map(t => t.textContent.trim())");
  console.log('tabs after second start', tabs);
  if (!tabs.some(t => t.includes('second.md'))) fail('second start did not open a tab');
  try { p2.kill(); } catch (_) {}
  // Rename the second file from its tab menu.
  await js("const t = [...document.querySelectorAll('#tabs > *')].find(t => t.textContent.includes('second.md')); t.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, clientX: 200, clientY: 10}));");
  await sleep(200);
  console.log('tab menu', await js("return [...document.querySelectorAll('#tab-context > button')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.textContent + (e.disabled ? '(off)' : ''))"));
  const ofTitle = await js("return [...document.querySelectorAll('#tab-context [title]')].map(e => e.title).filter(t => /folder|Explorer|file manager/.test(t))");
  console.log('folder item tooltip', ofTitle); if (ofTitle.some(t => t.includes('Explorer'))) fail('Explorer wording on Linux');
  await js("document.querySelector('[data-action=rename]').click()");
  await sleep(300);
  await js("const i = document.querySelector('.tab-rename'); i.value = 'renamed notes.md'; i.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));");
  await sleep(800);
  const renamedOnDisk = fs.existsSync(DIR + '/renamed notes.md') && !fs.existsSync(B);
  console.log('renamed on disk', renamedOnDisk, '| tabs', await js("return [...document.querySelectorAll('#tabs > *')].map(t => t.textContent.trim())"), '|', await js("return document.getElementById('status').textContent"));
  if (!renamedOnDisk) fail('rename');
  const r2 = await jsAsync("const done = arguments[arguments.length-1]; fetch('/api/recent', {method:'POST', headers:{'X-Column-Reader':'1'}}).then(r=>r.json()).then(j => done(j.files.map(f => f.name)), e=>done(String(e)))");
  console.log('recent after rename', r2);
  const clash = await jsAsync("const done = arguments[arguments.length-1]; fetch('/api/rename?path='+encodeURIComponent(arguments[0])+'&name='+encodeURIComponent('first file.txt'), {method:'POST', headers:{'X-Column-Reader':'1'}}).then(async r=>done([r.status, (await r.json()).error]), e=>done(String(e)))", [DIR + '/renamed notes.md']);
  console.log('rename onto existing file ->', clash);
  const sess = await jsAsync("const done = arguments[arguments.length-1]; setTimeout(()=>fetch('/api/session', {method:'POST', headers:{'X-Column-Reader':'1'}}).then(r=>r.json()).then(done, e=>done(String(e))), 1500)");
  console.log('session', JSON.stringify(sess.paths));
} catch (e) { fail(e.message); }
await req('DELETE', `/session/${sid}`).catch(() => {});
console.log(process.exitCode ? 'FAILED' : 'ALL OK');
