"""Builds the desktop (Tauri) page from the regular build's index.html.
Usage: python3 -I make_desktop_page.py <regular app dir> <dist dir>
The page keeps all of its local-helper features; a small script routes its /api/ requests to the
Rust side of the app instead of the Python helper."""
import re, shutil, sys
from pathlib import Path
src, dist = Path(sys.argv[1]), Path(sys.argv[2])
if dist.exists(): shutil.rmtree(dist)
dist.mkdir(parents=True)
for f in ['icon-192.png', 'icon-512.png', 'icon.ico']:
    shutil.copy(src / f, dist / f)
if (src / 'lang').is_dir():  # interface translations, loaded by the page as lang/<code>.js
    shutil.copytree(src / 'lang', dist / 'lang')
html = (src / 'index.html').read_text(encoding='utf-8')
m = re.search(r"const APP_VERSION = '([^']+)';", html)
version = m.group(1) + '-desktop'
html = html.replace(m.group(0), f"const APP_VERSION = '{version}';", 1)
shim = """<script>
// Desktop app: answer the page's local-helper requests (/api/...) from the app itself.
(function () {
  const T = window.__TAURI__;
  if (!T) return;
  const VERSION = '%s';
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const u = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (!u.pathname.startsWith('/api/')) return realFetch(input, init);
    if (u.pathname === '/api/ping')
      return new Response(JSON.stringify({ ok: true, dialogs: true, version: VERSION }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = init.body ? new Uint8Array(await new Response(init.body).arrayBuffer()) : new Uint8Array(0);
    const buf = await T.core.invoke('api', body, { headers: { 'x-api': encodeURIComponent(u.pathname + u.search) } });
    const bytes = new Uint8Array(buf);
    const headLen = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headLen)));
    const headers = { 'Content-Type': head.type };
    if (head.path) headers['X-File-Path'] = encodeURIComponent(head.path);
    return new Response(bytes.slice(4 + headLen), { status: head.status, headers });
  };
  // Clipboard through the app (the web view would ask for permission before every paste).
  if (navigator.clipboard) {
    try {
      navigator.clipboard.readText = () => T.core.invoke('plugin:clipboard-manager|read_text').then(t => t || '');
      navigator.clipboard.writeText = text => T.core.invoke('plugin:clipboard-manager|write_text', { text });
    } catch (_) {}
  }
  // macOS and Linux (beta): the page was written for Windows.
  const PLAT = /Mac/.test(navigator.platform) ? 'mac' : /Linux/.test(navigator.platform) ? 'linux' : 'win';
  window.COLUMN_TXT_PLATFORM = PLAT;
  document.documentElement.classList.add('plat-' + PLAT);
  if (PLAT === 'mac') {
    // Command (⌘) works wherever the page expects Ctrl; the Control key itself keeps working too.
    const asCtrl = e => { if (e.metaKey && !e.ctrlKey) try { Object.defineProperty(e, 'ctrlKey', { get: () => true }); } catch (_) {} };
    for (const t of ['keydown', 'keyup', 'keypress', 'wheel']) window.addEventListener(t, asCtrl, { capture: true });
  }
  if (PLAT !== 'win') {
    // Shortcut and Windows names in labels and tooltips.
    const swaps = PLAT === 'mac'
      ? [[/Ctrl\\+Tab/g, '\\u2303Tab'], [/Ctrl\\+/g, '\\u2318'], [/Alt\\+/g, '\\u2325'], [/\\bCtrl\\b/g, '\\u2318'], [/ \\/ \\u2318F4/g, ''],
         [/File Explorer/g, 'Finder'], [/Explorer/g, 'Finder']]
      : [[/File Explorer/g, 'the file manager'], [/Explorer/g, 'the file manager']];
    const fix = str => { let out = str; for (const [a, b] of swaps) out = out.replace(a, b); return out; };
    const ATTRS = ['title', 'aria-label', 'placeholder'];
    const fixNode = n => {
      if (n.nodeType === 3) { const v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
      if (n.nodeType !== 1 || n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'TEXTAREA' || n.isContentEditable) return;
      if (n.closest && n.closest('#reader')) return; // never touch the file's own text
      for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const f = fix(v); if (f !== v) n.setAttribute(a, f); } }
      for (const c of n.childNodes) fixNode(c);
    };
    const start = () => {
      fixNode(document.body);
      new MutationObserver(list => { for (const m of list) {
        if (m.type === 'attributes') fixNode(m.target);
        else if (m.type === 'characterData') { if (!(m.target.parentElement && m.target.parentElement.closest('#reader'))) fixNode(m.target); }
        else for (const n of m.addedNodes) { if (n.nodeType === 3 ? !(n.parentElement && n.parentElement.closest('#reader')) : true) fixNode(n); }
      } }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
  // Files opened from Explorer or dropped on the window arrive as 'open' messages, like the helper sent them.
  const RealEventSource = window.EventSource;
  window.EventSource = function (url) {
    if (!String(url).includes('/api/events')) return new RealEventSource(url);
    const target = new EventTarget();
    const es = { addEventListener: target.addEventListener.bind(target), removeEventListener: target.removeEventListener.bind(target), onopen: null, close() {} };
    const send = token => target.dispatchEvent(new MessageEvent('open', { data: token }));
    T.event.listen('open-file', e => send(e.payload)).then(async () => {
      if (es.onopen) es.onopen();
      for (const token of await T.core.invoke('pending_tokens')) send(token);
    });
    return es;
  };
})();
</script>
""" % version
# Consolas is a Windows font: fall back to the usual monospace fonts on macOS and Linux.
n0 = html.count('Consolas, "Courier New", monospace') + html.count("Consolas, 'Courier New', monospace")
html = html.replace('Consolas, "Courier New", monospace', 'Consolas, Menlo, "DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace')
html = html.replace("Consolas, 'Courier New', monospace", "Consolas, Menlo, 'DejaVu Sans Mono', 'Liberation Mono', 'Courier New', monospace")
html = html.replace('font-family: Consolas, monospace;', 'font-family: Consolas, Menlo, "DejaVu Sans Mono", monospace;')
assert n0 >= 3, 'Consolas font stacks moved'
html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + shim, 1) if '<meta charset="utf-8">' in html else sys.exit('no meta charset')
# No service worker or browser install prompt inside the desktop app.
old = "if ('serviceWorker' in navigator && location.protocol !== 'file:') {"
assert old in html
html = html.replace(old, "if (!window.__TAURI__ && 'serviceWorker' in navigator && location.protocol !== 'file:') {", 1)

# Own title bar: the Windows title bar is turned off (tauri.conf "decorations": false) and the tab bar
# takes its place, like the installed web app's window controls overlay. On macOS the tab bar sits under the
# system's red/yellow/green buttons (tauri.macos.conf.json titleBarStyle Overlay); Linux keeps its own title bar.
frame_css = """<style>
  body.tauri-frame #app-title { display: flex; }
  body.tauri-frame #tabbar { padding-right: 0; }
  #win-controls { display: none; margin-left: auto; align-self: stretch; flex: 0 0 auto;
    -webkit-app-region: no-drag; app-region: no-drag; position: relative; z-index: 2; }
  body.tauri-frame #win-controls { display: flex; }
  body.tauri-frame #new-tab { margin-right: 12px; }
  #win-controls button {
    -webkit-app-region: no-drag; app-region: no-drag;
    width: 46px; height: 100%; padding: 0; margin: 0; border: 0; border-radius: 0; background: transparent; color: #c9ccd1;
    display: grid; place-items: center; cursor: default; transition: background-color .1s linear;
  }
  /* Hover is tracked in script (.hot): CSS :hover sticks after minimize/maximize moves the window. */
  #win-controls button.hot { background: #2d3138; color: #fff; }
  #win-controls button.hot:active { background: #3a3f48; }
  #win-controls button.close.hot { background: #c42b1c; color: #fff; }
  #win-controls button.close.hot:active { background: #b22a1b; }
  /* macOS: the system's red/yellow/green buttons sit over the left end of the tab bar. */
  html.plat-mac body.tauri-frame #win-controls { display: none; }
  html.plat-mac body.tauri-frame #tabbar { padding-left: 78px; }
  html.plat-mac body.tauri-frame #new-tab { margin-right: 8px; }
  #win-controls svg { width: 10px; height: 10px; stroke: currentColor; stroke-width: 1; fill: none; shape-rendering: crispEdges; }
</style>
"""
controls = ('<div id="win-controls">'
  '<button type="button" class="min" title="Minimize" aria-label="Minimize"><svg viewBox="0 0 10 10"><path d="M0 5.5h10"/></svg></button>'
  '<button type="button" class="max" title="Maximize" aria-label="Maximize"><svg viewBox="0 0 10 10"><rect x="0.5" y="0.5" width="9" height="9"/></svg></button>'
  '<button type="button" class="close" title="Close" aria-label="Close"><svg viewBox="0 0 10 10"><path d="M0 0l10 10M10 0L0 10"/></svg></button>'
  '</div>')
frame_js = """<script>
(function () {
  const T = window.__TAURI__;
  if (!T || !T.window) return;
  const win = T.window.getCurrentWindow();
  const PLAT = window.COLUMN_TXT_PLATFORM || 'win';
  // Closing the window (X button, Alt+F4, taskbar, Cmd+Q): ask about unsaved files first, like closing a tab.
  let closing = false;
  win.onCloseRequested(async e => {
    if (closing) return;
    if (window.columnTxtConfirmClose && !(await window.columnTxtConfirmClose())) { e.preventDefault(); return; }
    closing = true;
  });
  // Linux keeps the desktop's own title bar (tauri.linux.conf.json), so the tab bar stays a plain tab bar.
  if (PLAT === 'linux') return;
  document.body.classList.add('tauri-frame');
  const bar = document.getElementById('tabbar');
  const box = document.getElementById('win-controls');
  const maxBtn = box.querySelector('.max');
  const MAX = '<svg viewBox="0 0 10 10"><rect x="0.5" y="0.5" width="9" height="9"/></svg>';
  const RESTORE = '<svg viewBox="0 0 10 10"><rect x="0.5" y="2.5" width="7" height="7"/><path d="M2.5 2.5V0.5h7v7h-2"/></svg>';
  async function syncMax() {
    const m = await win.isMaximized();
    maxBtn.innerHTML = m ? RESTORE : MAX;
    maxBtn.title = m ? 'Restore down' : 'Maximize';
  }
  const buttons = [...box.querySelectorAll('button')];
  const cool = () => buttons.forEach(b => b.classList.remove('hot'));
  for (const b of buttons) {
    b.addEventListener('pointerenter', () => { cool(); b.classList.add('hot'); });
    b.addEventListener('pointerleave', () => b.classList.remove('hot'));
    b.addEventListener('mousedown', e => e.stopPropagation()); // never start a window drag from a button
  }
  window.addEventListener('blur', cool);
  document.addEventListener('mouseleave', cool);
  box.querySelector('.min').addEventListener('click', () => { cool(); win.minimize(); });
  maxBtn.addEventListener('click', () => { cool(); win.toggleMaximize(); });
  box.querySelector('.close').addEventListener('click', () => win.close());
  win.onResized(() => { cool(); syncMax(); }); syncMax();
  // The empty parts of the tab bar move the window; double-click maximizes, like a title bar.
  const isEmpty = t => t === bar || t.id === 'tabs' || t.id === 'app-title' || (t.closest && t.closest('#app-title'));
  bar.addEventListener('mousedown', e => {
    if (e.button !== 0 || !isEmpty(e.target)) return;
    if (e.detail === 2) { win.toggleMaximize(); return; }
    win.startDragging();
  });
})();
</script>
"""
html = html.replace('</head>', frame_css + '</head>', 1)
needle = '<span class="new-tab-label">New file, open a file, or recent files</span></button></div>'
assert needle in html
html = html.replace(needle, needle[:-len('</div>')] + controls + '</div>', 1)
html = html.replace('</body>', frame_js + '</body>', 1)
(dist / 'index.html').write_text(html, encoding='utf-8')
print('desktop page', version)
