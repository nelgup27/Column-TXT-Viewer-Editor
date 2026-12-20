"""Turn the regular Column TXT Viewer & Editor build into the Microsoft Store (hosted PWA) build.
Usage: python3 -I make_store_build.py <regular_app_dir> <out_dir>
Removes the local Python helper, launcher and registry pieces; the app saves with the browser's
File System Access API (Edge, which runs Store PWAs, has it). Adds Windows file handling."""
import json, re, shutil, sys
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
if out.exists(): shutil.rmtree(out)
out.mkdir(parents=True)
for f in ['icon-192.png', 'icon-512.png', 'icon.ico']:
    shutil.copy(src / f, out / f)
# The icon's artwork sits inside the maskable safe zone (centre 80%), so it doubles as the maskable icon.
shutil.copy(src / 'icon-512.png', out / 'icon-512-maskable.png')

html = (src / 'index.html').read_text(encoding='utf-8')
def sub(old, new, count=1):
    global html
    n = html.count(old)
    if n < 1: sys.exit(f'pattern not found: {old[:70]!r}')
    html = html.replace(old, new) if count == 0 else html.replace(old, new, count)

m = re.search(r"const APP_VERSION = '([^']+)';", html)
base_version = m.group(1)
sub(m.group(0), f"const APP_VERSION = '{base_version}-store';\n  const STORE_BUILD = true; // Microsoft Store build: no local helper server")
# Never talk to the local server.
sub("  function checkServer() {\n", "  function checkServer() {\n    if (STORE_BUILD) { serverFiles = false; serverUp = false; serverProblem = ''; return Promise.resolve(); }\n")
sub("    if (!serverFiles && !serverUp && location.protocol !== 'file:' && Date.now()",
    "    if (!STORE_BUILD && !serverFiles && !serverUp && location.protocol !== 'file:' && Date.now()")
sub("  async function needServer() {\n", "  async function needServer() {\n    if (STORE_BUILD) return;\n")
sub("  async function startServer() {\n", "  async function startServer() {\n    if (STORE_BUILD) return false;\n")
sub("  if (location.protocol !== 'file:' && window.EventSource) {", "  if (!STORE_BUILD && location.protocol !== 'file:' && window.EventSource) {")
sub("  async function locateHandle(h, id) {\n", "  async function locateHandle(h, id) {\n    if (STORE_BUILD) return;\n")
# Windows "Open with" picker needs the helper: drop it from the tab menu.
sub('<button type="button" role="menuitem" data-action="open-with">', '<button type="button" role="menuitem" data-action="open-with" hidden>')
# Brave flag button / ?file= tokens are helper features.
sub("fileAccessButton.hidden = !(navigator.brave", "fileAccessButton.hidden = STORE_BUILD || !(navigator.brave")
sub("  const openToken = new URLSearchParams(location.search).get('file');",
    "  const openToken = STORE_BUILD ? null : new URLSearchParams(location.search).get('file');")
# Files opened from Windows (file_handlers in the manifest) arrive through the launch queue.
launch = r"""
  // Store build: files opened from Windows (double-click, Open with) arrive here, with handles that can save in place.
  if ('launchQueue' in window) {
    window.launchQueue.setConsumer(async params => {
      for (const handle of (params.files || [])) {
        if (!handle || handle.kind !== 'file') continue;
        try {
          captureDoc();
          let open = null;
          for (const d of docs) { if (d.handle) { let same = false; try { same = await d.handle.isSameEntry(handle); } catch (_) {} if (same) { open = d; break; } } }
          if (open) { activateDoc(open); continue; }
          const file = await handle.getFile();
          showText(await file.text(), file.name, file.size, handle);
          rememberHandle(handle);
          captureDoc(); renderTabs();
        } catch (err) { updateStatus('Could not open ' + (handle.name || 'that file') + '.'); }
      }
    });
  }
"""
sub("  const observer = new MutationObserver(savePreferences);", launch + "  const observer = new MutationObserver(savePreferences);")
assert 'column-txt-viewer:start' in html  # still present but unreachable
(out / 'index.html').write_text(html, encoding='utf-8')

sw = (src / 'service-worker.js').read_text(encoding='utf-8')
sw = re.sub(r"const CACHE = '[^']+';", "const CACHE = 'column-txt-store-v1';", sw)
sw = sw.replace("const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];",
                "const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-512-maskable.png'];")
(out / 'service-worker.js').write_text(sw, encoding='utf-8')

man = json.loads((src / 'manifest.webmanifest').read_text(encoding='utf-8'))
TEXT_EXTS = ['.txt', '.text', '.md', '.markdown', '.log', '.csv', '.tsv', '.json', '.jsonl', '.xml', '.yaml', '.yml',
             '.ini', '.cfg', '.conf', '.toml', '.env', '.properties', '.tex', '.srt', '.vtt', '.nfo', '.rst', '.org',
             '.diff', '.patch', '.lst']
man.update({
    'lang': 'en',
    'dir': 'ltr',
    'categories': ['productivity', 'utilities'],
    'icons': man['icons'] + [{'src': 'icon-512-maskable.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}],
    'display_override': ['window-controls-overlay', 'standalone'],
    'launch_handler': {'client_mode': 'focus-existing'},
    'file_handlers': [{'action': './', 'accept': {'text/plain': TEXT_EXTS}}],
    'screenshots': [
        {'src': 'screenshots/wide-1.png', 'sizes': '1366x768', 'type': 'image/png', 'form_factor': 'wide', 'label': 'Text flowing in resizable columns'},
        {'src': 'screenshots/wide-2.png', 'sizes': '1366x768', 'type': 'image/png', 'form_factor': 'wide', 'label': 'Editing a file with the controls bar open'},
    ],
})
(out / 'manifest.webmanifest').write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding='utf-8')
print('store build from', base_version)

(out / 'privacy.html').write_text("""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy policy · Column TXT Viewer &amp; Editor</title>
<style>body{font:16px/1.6 Segoe UI,system-ui,sans-serif;background:#17191d;color:#e4e4df;max-width:720px;margin:40px auto;padding:0 20px}a{color:#8fb0e0}</style>
</head><body>
<h1>Privacy policy</h1>
<p><strong>Column TXT Viewer &amp; Editor</strong> works entirely on your device.</p>
<ul>
<li>The files you open are read and saved only on your computer. Their contents are never uploaded or sent anywhere.</li>
<li>Your settings, recent files list and column layout are stored locally in the app's own storage on your device.</li>
<li>The app has no accounts, no ads, no analytics and no tracking, and it does not share any data with third parties.</li>
<li>After the first start the app works offline.</li>
</ul>
<p>Uninstalling the app removes its stored settings.</p>
</body></html>
""", encoding='utf-8')
