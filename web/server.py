"""Local server for Column TXT Viewer & Editor.

Serves the app on 127.0.0.1 only, and lets the app open and save TXT files in place through the
normal Windows Open / Save dialogs (so saving works in every browser, not only Chrome and Edge).

Safety: it only listens on this computer, only accepts requests from the app's own page, and only
writes to files you picked in one of its dialogs during this session.
"""
import http.server
import json
import os
import sys
import threading
import urllib.parse

VERSION = "2026.12.18-184"  # must match launch.ps1 and the app page
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
ROOT = os.path.dirname(os.path.abspath(__file__))
ORIGINS = {f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"}
allowed_paths = set()  # files picked in a dialog (or opened from Windows) this session; only these can be written
pending_files = {}     # one-time tokens for files opened from Windows ("Open with" / double-click)
open_queue = []        # tokens waiting to be sent to an app window, which opens each in a new tab
open_signal = threading.Condition()
delivered = {}         # token -> time it was sent to a window (re-sent if that window never takes it)
live_windows = []      # connection ids of open app windows, oldest first; files go to the newest
window_counter = [0]
dialog_lock = threading.Lock()

# The server closes itself shortly after the last app window closes. Each open app page keeps one
# connection to /api/events; when none are left for IDLE_SECONDS, the server stops.
IDLE_SECONDS = 8
STARTUP_GRACE = 60  # time allowed for the browser to open the app after the server starts
import time
clients = 0
clients_lock = threading.Lock()
idle_since = time.time() + STARTUP_GRACE - IDLE_SECONDS
FILE_TYPES = [("Text files", "*.txt *.text *.md *.markdown *.log *.csv *.tsv *.json *.jsonl *.xml *.yaml *.yml *.ini *.cfg *.conf *.config *.toml *.env *.properties *.tex *.bib *.srt *.vtt *.sub *.nfo *.diz *.asc *.rst *.adoc *.org *.gitignore *.gitattributes *.editorconfig *.lst *.out *.err *.diff *.patch"), ("All files", "*.*")]

# Recent files (for the + menu). Kept in the user's AppData folder, newest first. Only paths that were
# picked in a dialog or opened from Windows get in, and only those can be reopened from the menu.
RECENT_MAX = 15
RECENT_FILE = os.environ.get("CTR_RECENT_FILE") or os.path.join(
    os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), ".config"),
    "Column TXT Viewer and Editor", "recent.json")
recent_lock = threading.Lock()
# Files that were open in the app (tab order), so the + menu can reopen the previous session.
SESSION_FILE = os.environ.get("CTR_SESSION_FILE") or os.path.join(os.path.dirname(RECENT_FILE), "session.json")


def load_session():
    try:
        with open(SESSION_FILE, encoding="utf-8") as f:
            data = json.load(f)
        paths = [p for p in data.get("paths", []) if isinstance(p, str)][:200]
        active = data.get("active", 0) if isinstance(data.get("active", 0), int) else 0
        return {"paths": paths, "active": active}
    except Exception:
        return {"paths": [], "active": 0}


def store_session(paths, active):
    try:
        os.makedirs(os.path.dirname(SESSION_FILE), exist_ok=True)
        with open(SESSION_FILE, "w", encoding="utf-8") as f:
            json.dump({"paths": paths, "active": active}, f, ensure_ascii=False)
    except Exception:
        pass


def load_recent_entries():
    """[(path, time opened in ms)], newest first. Older lists held plain paths."""
    try:
        with open(RECENT_FILE, encoding="utf-8") as f:
            items = json.load(f)
        out = []
        for it in items:
            if isinstance(it, str):
                out.append((it, 0))
            elif isinstance(it, dict) and isinstance(it.get("path"), str):
                out.append((it["path"], it.get("time", 0) if isinstance(it.get("time", 0), (int, float)) else 0))
        return out[:RECENT_MAX]
    except Exception:
        return []


def load_recent():
    return [p for p, _ in load_recent_entries()]


def store_recent(entries):
    try:
        os.makedirs(os.path.dirname(RECENT_FILE), exist_ok=True)
        with open(RECENT_FILE, "w", encoding="utf-8") as f:
            json.dump([{"path": p, "time": t} for p, t in entries[:RECENT_MAX]], f, ensure_ascii=False, indent=0)
    except Exception:
        pass


def same_path(a, b):
    return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def add_recent(path):
    with recent_lock:
        entries = [(p, t) for p, t in load_recent_entries() if not same_path(p, path)]
        store_recent([(path, int(time.time() * 1000))] + entries)


def remove_recent(path):
    with recent_lock:
        entries = load_recent_entries()
        store_recent([(p, t) for p, t in entries if not same_path(p, path)] if path else [])


PS_DIALOG = r"""
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Opacity = 0
$owner.Show()
$owner.Activate()
if ($env:CTR_KIND -eq 'open') { $d = New-Object System.Windows.Forms.OpenFileDialog }
else { $d = New-Object System.Windows.Forms.SaveFileDialog; $d.DefaultExt = 'txt'; $d.AddExtension = $true; $d.FileName = $env:CTR_NAME }
$d.Title = $env:CTR_TITLE
$d.Filter = 'Text files|*.txt;*.text;*.md;*.markdown;*.log;*.csv;*.tsv;*.json;*.jsonl;*.xml;*.yaml;*.yml;*.ini;*.cfg;*.conf;*.config;*.toml;*.env;*.properties;*.tex;*.bib;*.srt;*.vtt;*.sub;*.nfo;*.diz;*.asc;*.rst;*.adoc;*.org;*.gitignore;*.gitattributes;*.editorconfig;*.lst;*.out;*.err;*.diff;*.patch|All files (*.*)|*.*'
if ($env:CTR_DIR -and (Test-Path -LiteralPath $env:CTR_DIR)) { $d.InitialDirectory = $env:CTR_DIR }
if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) }
$owner.Close()
"""


def dialogs_available():
    if os.name == "nt":
        return True
    try:
        import tkinter  # noqa: F401
        return True
    except Exception:
        return False


def run_dialog(kind, title="", initialfile="", initialdir=""):
    """Show a native Open/Save dialog on top of other windows. Returns a path or ''."""
    with dialog_lock:
        if os.name == "nt":
            # Windows: the standard Windows dialogs, through PowerShell (always present on Windows).
            import subprocess
            env = dict(os.environ, CTR_KIND=kind, CTR_TITLE=title, CTR_NAME=initialfile, CTR_DIR=initialdir)
            out = subprocess.run(
                ["powershell", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", PS_DIALOG],
                env=env, capture_output=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            return out.stdout.decode("utf-8-sig", "replace").strip()
        import tkinter
        from tkinter import filedialog
        root = tkinter.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        root.update()
        try:
            opts = {"parent": root, "filetypes": FILE_TYPES, "title": title}
            if initialdir:
                opts["initialdir"] = initialdir
            if kind == "open":
                return filedialog.askopenfilename(**opts) or ""
            return filedialog.asksaveasfilename(defaultextension=".txt", initialfile=initialfile, **opts) or ""
        finally:
            root.destroy()


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, *args):
        pass  # keep the server window quiet

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _json(self, code, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _file(self, path, data):
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-File-Path", urllib.parse.quote(path))
        self.end_headers()
        self.wfile.write(data)

    def _trusted(self):
        # Only the app's own page may use the file API (blocks other websites from calling it).
        origin = self.headers.get("Origin")
        return self.headers.get("X-Column-Reader") == "1" and (origin is None or origin in ORIGINS)

    def do_GET(self):
        if self.path.startswith("/api/events"):
            return self._events()
        if self.path.startswith("/api/ping"):
            if not self._trusted():
                return self._json(403, {"error": "forbidden"})
            return self._json(200, {"ok": True, "dialogs": dialogs_available(), "version": VERSION, "root": ROOT})
        return super().do_GET()

    def do_POST(self):
        if not self._trusted():
            return self._json(403, {"error": "forbidden"})
        url = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(url.query)
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        try:
            if url.path == "/api/register":
                # Sent by open_with.pyw when Windows opens a .txt file with this app.
                path = os.path.abspath(query.get("path", [""])[0])
                if not os.path.isfile(path):
                    return self._json(404, {"error": "File not found"})
                import secrets
                token = secrets.token_urlsafe(16)
                pending_files[token] = path
                with open_signal:
                    open_queue.append(token)
                    open_signal.notify_all()
                with clients_lock:
                    app_open = clients > 0
                # The open app window (or the next one to start) receives the file and shows it in a new tab.
                return self._json(200, {"token": token, "appOpen": app_open})
            if url.path == "/api/taken":
                return self._json(200, {"taken": query.get("token", [""])[0] not in pending_files})
            if url.path == "/api/take":
                path = pending_files.pop(query.get("token", [""])[0], None)
                if not path:
                    return self._json(404, {"error": "This file link has already been used."})
                with open(path, "rb") as f:
                    data = f.read()
                allowed_paths.add(path)
                add_recent(path)
                return self._file(path, data)
            if url.path == "/api/recent":
                files = [{"path": p, "name": os.path.basename(p), "folder": os.path.dirname(p),
                          "exists": os.path.isfile(p), "time": t} for p, t in load_recent_entries()]
                return self._json(200, {"files": files})
            if url.path == "/api/recent/remove":
                remove_recent(query.get("path", [""])[0])  # empty path clears the list
                return self._json(200, {"ok": True})
            if url.path == "/api/locate":
                # Finds where a dragged-in file lives (browsers don't say), to show its folder in Recent files.
                name = query.get("name", [""])[0]
                size = int(query.get("size", ["-1"])[0] or -1)  # -1 / 0 when not known
                mtime = float(query.get("mtime", ["0"])[0] or 0)
                path = locate_file(name, size, mtime)
                return self._json(200, {"folder": os.path.dirname(path) if path else ""})
            if url.path == "/api/openflags":
                # Brave won't open its settings pages when asked from outside, so this opens a new Brave window
                # (its address bar has focus); the app has already copied the settings address for pasting.
                exe = find_brave()
                if not exe:
                    return self._json(404, {"error": "Brave was not found"})
                import subprocess
                subprocess.Popen([exe, "--new-window"], close_fds=True)
                return self._json(200, {"ok": True})
            if url.path == "/api/openwith":
                # Shows Windows' "Open with" chooser for a file the app has open, to open it in another program.
                want = query.get("path", [""])[0]
                path = None
                if want:
                    known = list(allowed_paths) + load_recent() + load_session()["paths"]
                    path = next((p for p in known if same_path(p, want)), None)
                    if not path:
                        return self._json(403, {"error": "That file was not opened through the app."})
                else:  # a dragged-in file: find it the same way Recent files does
                    path = locate_file(query.get("name", [""])[0], int(query.get("size", ["-1"])[0] or -1),
                                       float(query.get("mtime", ["0"])[0] or 0))
                    if not path:
                        return self._json(404, {"error": "Could not find where this file is on your computer."})
                if not os.path.isfile(path):
                    return self._json(404, {"error": "File not found (it may have been moved or deleted)."})
                if os.name != "nt":
                    return self._json(501, {"error": "Open with is only available on Windows."})
                import subprocess
                target = os.path.abspath(path)
                # Windows 10/11's own "How do you want to open this file?" window; older Windows: the rundll32 form.
                sysdir = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32")
                openwith = os.path.join(sysdir, "OpenWith.exe")
                try:
                    if os.path.isfile(openwith):
                        proc = subprocess.Popen([openwith, target], close_fds=True)
                    else:
                        proc = subprocess.Popen([os.path.join(sysdir, "rundll32.exe"), "shell32.dll,OpenAs_RunDLL", target], close_fds=True)
                    # Started by this hidden server, the chooser opens without focus and Windows closes it at the
                    # first click; hand it the focus once its window appears.
                    threading.Thread(target=focus_process_window, args=(proc.pid,), daemon=True).start()
                except OSError as err:
                    return self._json(500, {"error": "Windows would not show Open with: " + str(err)})
                return self._json(200, {"ok": True, "path": path})
            if url.path == "/api/session":
                session = load_session()
                session["files"] = [{"path": p, "name": os.path.basename(p), "exists": os.path.isfile(p)}
                                    for p in session["paths"]]
                return self._json(200, session)
            if url.path == "/api/session/set":
                data = json.loads(body.decode("utf-8") or "{}")
                # Only files the app really opened or saved through this server can be remembered.
                paths = [p for p in data.get("paths", []) if isinstance(p, str) and
                         any(same_path(p, a) for a in allowed_paths)][:200]
                if paths:  # an empty window keeps the previous session available
                    active = data.get("active", 0)
                    store_session(paths, active if isinstance(active, int) and 0 <= active < len(paths) else 0)
                return self._json(200, {"ok": True, "stored": len(paths)})
            if url.path == "/api/openrecent":
                want = query.get("path", [""])[0]
                path = next((p for p in load_recent() + load_session()["paths"] if want and same_path(p, want)), None)
                if not path:
                    return self._json(403, {"error": "That file is not in the recent files list."})
                if not os.path.isfile(path):
                    return self._json(404, {"error": "File not found (it may have been moved or deleted)."})
                with open(path, "rb") as f:
                    data = f.read()
                allowed_paths.add(path)
                add_recent(path)
                return self._file(path, data)
            if url.path in ("/api/rename", "/api/openfolder"):
                want = query.get("path", [""])[0]
                known = list(allowed_paths) + load_recent() + load_session()["paths"]
                path = next((p for p in known if want and same_path(p, want)), None)
                if not path:
                    return self._json(403, {"error": "That file was not opened through the app."})
                if not os.path.isfile(path):
                    return self._json(404, {"error": "File not found (it may have been moved or deleted)."})
                if url.path == "/api/openfolder":
                    import subprocess
                    if os.name == "nt":
                        subprocess.Popen('explorer /select,"%s"' % os.path.abspath(path), close_fds=True)
                    else:
                        subprocess.Popen(["xdg-open", os.path.dirname(os.path.abspath(path))], close_fds=True)
                    return self._json(200, {"ok": True})
                name = query.get("name", [""])[0].strip()
                if (not name or any(c in name for c in '\\/:*?"<>|') or set(name) <= {"."} or name.endswith((".", " "))
                        or any(ord(c) < 32 for c in name)):
                    return self._json(400, {"error": "That name can't be used for a file."})
                target = os.path.join(os.path.dirname(os.path.abspath(path)), name)
                if os.path.exists(target) and not same_path(target, path):
                    return self._json(409, {"error": "A file named %s is already in that folder." % name})
                os.rename(path, target)
                allowed_paths.add(target)
                with recent_lock:
                    store_recent([(target if same_path(p, path) else p, t) for p, t in load_recent_entries()])
                session = load_session()
                if any(same_path(p, path) for p in session["paths"]):
                    store_session([target if same_path(p, path) else p for p in session["paths"]], session["active"])
                return self._json(200, {"path": target, "name": name})
            if url.path == "/api/stat":
                # Size and modified time of an open file, so the app can tell when another program changed it.
                want = query.get("path", [""])[0]
                known = list(allowed_paths) + load_recent() + load_session()["paths"]
                path = next((p for p in known if want and same_path(p, want)), None)
                if not path:
                    return self._json(403, {"error": "That file was not opened through the app."})
                try:
                    st = os.stat(path)
                except OSError:
                    return self._json(200, {"exists": False})
                return self._json(200, {"exists": True, "mtime": int(st.st_mtime * 1000), "size": st.st_size})
            if url.path == "/api/reload":
                # Reads an open file again (only files the app opened or saved, or listed in recent/session).
                want = query.get("path", [""])[0]
                known = list(allowed_paths) + load_recent() + load_session()["paths"]
                path = next((p for p in known if want and same_path(p, want)), None)
                if not path:
                    return self._json(403, {"error": "That file was not opened through the app."})
                if not os.path.isfile(path):
                    return self._json(404, {"error": "File not found (it may have been moved or deleted)."})
                with open(path, "rb") as f:
                    data = f.read()
                allowed_paths.add(path)
                return self._file(path, data)
            if url.path == "/api/open":
                path = run_dialog("open", title="Open TXT file")
                if not path:
                    return self._json(200, {"cancelled": True})
                path = os.path.abspath(path)
                with open(path, "rb") as f:
                    data = f.read()
                allowed_paths.add(path)
                add_recent(path)
                return self._file(path, data)
            if url.path == "/api/save":
                path = os.path.abspath(query.get("path", [""])[0])
                if path not in allowed_paths:
                    return self._json(403, {"error": "Choose the file with Save as first."})
                write_file(path, body)
                return self._json(200, {"path": path, "name": os.path.basename(path), "size": len(body)})
            if url.path == "/api/saveas":
                name = query.get("name", ["untitled.txt"])[0]
                start = query.get("dir", [""])[0]
                path = run_dialog("save", title="Save TXT file", initialfile=os.path.basename(name),
                                  initialdir=start if start and os.path.isdir(start) else "")
                if not path:
                    return self._json(200, {"cancelled": True})
                path = os.path.abspath(path)
                write_file(path, body)
                allowed_paths.add(path)
                add_recent(path)
                return self._json(200, {"path": path, "name": os.path.basename(path), "size": len(body)})
        except Exception as err:  # report problems to the app instead of crashing
            return self._json(500, {"error": str(err)})
        return self._json(404, {"error": "not found"})


    def _events(self):
        global clients, idle_since
        origin = self.headers.get("Origin")
        if origin is not None and origin not in ORIGINS:
            return self._json(403, {"error": "forbidden"})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        with clients_lock:
            clients += 1
        with open_signal:
            window_counter[0] += 1
            me = window_counter[0]
            live_windows.append(me)
            open_signal.notify_all()
        try:
            while True:
                with open_signal:
                    if not open_queue or live_windows[-1] != me:
                        open_signal.wait(3)
                    if live_windows and live_windows[-1] == me:
                        tokens = open_queue[:]
                        open_queue.clear()
                    else:
                        tokens = []
                message = b"".join(b"event: open\ndata: " + t.encode() + b"\n\n" for t in tokens) or b": alive\n\n"
                for t in tokens:
                    delivered[t] = time.time()
                try:
                    self.wfile.write(message)
                    self.wfile.flush()
                except Exception:
                    with open_signal:
                        open_queue[:0] = tokens  # not delivered: give them to another window
                    raise
        except Exception:
            pass  # the app page closed or reloaded
        finally:
            with open_signal:
                if me in live_windows:
                    live_windows.remove(me)
                open_signal.notify_all()
            with clients_lock:
                clients -= 1
                if clients == 0:
                    idle_since = time.time()



def focus_process_window(pid, timeout=8.0):
    """Bring the first visible window of process `pid` to the front with keyboard focus (Windows only)."""
    if os.name != "nt":
        return False
    try:
        import ctypes
        from ctypes import wintypes as wt
        user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32
        user32.GetForegroundWindow.restype = wt.HWND
        user32.GetWindowThreadProcessId.argtypes = [wt.HWND, ctypes.POINTER(wt.DWORD)]
        user32.GetWindowThreadProcessId.restype = wt.DWORD
        user32.IsWindowVisible.argtypes = [wt.HWND]
        user32.SetForegroundWindow.argtypes = [wt.HWND]
        user32.BringWindowToTop.argtypes = [wt.HWND]
        user32.SetFocus.argtypes = [wt.HWND]
        user32.AttachThreadInput.argtypes = [wt.DWORD, wt.DWORD, wt.BOOL]
        enum_proc = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
        found = []

        def collect(hwnd, _):
            owner = wt.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
            if owner.value == pid and user32.IsWindowVisible(hwnd):
                found.append(hwnd)
            return True
        callback = enum_proc(collect)
        end = time.time() + timeout
        while time.time() < end:
            found.clear()
            user32.EnumWindows(callback, 0)
            if found:
                hwnd = found[0]
                time.sleep(0.15)  # let it finish appearing
                fg = user32.GetForegroundWindow()
                fg_thread = user32.GetWindowThreadProcessId(fg, None) if fg else 0
                me = kernel32.GetCurrentThreadId()
                attached = bool(fg_thread) and fg_thread != me and user32.AttachThreadInput(me, fg_thread, True)
                try:
                    user32.BringWindowToTop(hwnd)
                    user32.SetForegroundWindow(hwnd)
                    user32.SetFocus(hwnd)
                finally:
                    if attached:
                        user32.AttachThreadInput(me, fg_thread, False)
                if user32.GetForegroundWindow() != hwnd:
                    # Last resort: a synthetic Alt tap counts as user input, which lets SetForegroundWindow work.
                    user32.keybd_event(0x12, 0, 0, 0)
                    user32.keybd_event(0x12, 0, 2, 0)
                    user32.SetForegroundWindow(hwnd)
                return True
            time.sleep(0.1)
    except Exception:
        pass
    return False

def watch_for_idle(server):
    while True:
        time.sleep(1)
        # A window that was closing may have been sent a file without opening it: send it again.
        with open_signal:
            for t, when in list(delivered.items()):
                if t not in pending_files:
                    delivered.pop(t, None)
                elif time.time() - when > 2.5 and t not in open_queue:
                    delivered.pop(t, None)
                    open_queue.append(t)
                    open_signal.notify_all()
        with clients_lock:
            idle = clients == 0 and time.time() - idle_since > IDLE_SECONDS
        if idle and not dialog_lock.locked():
            server.shutdown()
            return


located = {}


PS_FIND = r"""
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$name = $env:CTR_FIND_NAME -replace "'", "''"
try {
  $c = New-Object -ComObject ADODB.Connection
  $c.Open("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")
  $r = $c.Execute("SELECT TOP 50 System.ItemPathDisplay FROM SYSTEMINDEX WHERE System.FileName = '$name'")
  while (-not $r.EOF) { [Console]::Out.WriteLine($r.Fields.Item(0).Value); $r.MoveNext() }
  $r.Close(); $c.Close()
} catch { }
"""


def search_index(name):
    """Files with this name that Windows Search knows about (fast; Windows only)."""
    if os.name != "nt":
        return []
    try:
        import subprocess
        out = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", PS_FIND],
                             capture_output=True, timeout=8, env={**os.environ, "CTR_FIND_NAME": name},
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return [l.strip() for l in out.stdout.decode("utf-8", "ignore").splitlines() if l.strip()]
    except Exception:
        return []


def search_roots():
    home = os.path.expanduser("~")
    roots = [os.path.dirname(p) for p in load_recent()]
    for sub in ("Desktop", "Documents", "Downloads", "OneDrive", os.path.join("OneDrive", "Desktop"),
                os.path.join("OneDrive", "Documents"), ""):
        roots.append(os.path.join(home, sub))
    if os.name == "nt":  # then every drive
        import string
        roots += [f"{d}:\\" for d in string.ascii_uppercase if os.path.isdir(f"{d}:\\")]
    else:
        roots.append("/")
    return [r for r in roots if r and os.path.isdir(r)]


def locate_file(name, size, mtime_ms, budget=20.0):
    """Path of the dragged-in file: same name, and the same size and modified time where known."""
    if not name or os.sep in name or "/" in name:
        return None
    key = (name.lower(), size, int(mtime_ms // 2000))
    if key in located and os.path.isfile(located[key]):
        return located[key]

    def exact(path):
        try:
            st = os.stat(path)
        except OSError:
            return False
        return (size < 0 or st.st_size == size) and (not mtime_ms or abs(st.st_mtime * 1000 - mtime_ms) < 2000)

    name_matches = []
    for path in search_index(name):
        if os.path.basename(path).lower() == name.lower() and os.path.isfile(path):
            if exact(path):
                located[key] = path
                return path
            name_matches.append(path)
    skip = {"appdata", "node_modules", ".git", "$recycle.bin", "windows", "program files", "program files (x86)",
            "programdata", "system volume information", "proc", "sys", "dev"}
    seen, deadline = set(), time.time() + budget
    queue = search_roots()
    while queue and time.time() < deadline:
        folder = queue.pop(0)
        norm = os.path.normcase(os.path.abspath(folder))
        if norm in seen:
            continue
        seen.add(norm)
        try:
            entries = list(os.scandir(folder))
        except OSError:
            continue
        for e in entries:
            try:
                if e.is_file(follow_symlinks=False):
                    if e.name.lower() == name.lower():
                        if exact(e.path):
                            located[key] = e.path
                            return e.path
                        if e.path not in name_matches:
                            name_matches.append(e.path)
                elif e.is_dir(follow_symlinks=False) and not e.name.startswith(".") and e.name.lower() not in skip:
                    queue.append(e.path)
            except OSError:
                pass
    # Not an exact match: accept a file with the same name and size, or the only file with that name.
    same_size = [p for p in name_matches if size >= 0 and os.path.getsize(p) == size]
    if len(same_size) == 1:
        return same_size[0]
    if len(name_matches) == 1:
        return name_matches[0]
    return None


BRAVE_FLAG_URL = "brave://flags/#file-system-access-api"


def find_brave():
    """Path of brave.exe (default browser first, then the usual install folders)."""
    candidates = []
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice") as k:
            prog_id = winreg.QueryValueEx(k, "ProgId")[0]
        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, prog_id + r"\shell\open\command") as k:
            command = winreg.QueryValueEx(k, "")[0]
        candidates.append(command.split('"')[1] if command.startswith('"') else command.split()[0])
    except Exception:
        pass
    for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), os.environ.get("LOCALAPPDATA")):
        if base:
            candidates.append(os.path.join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"))
    for exe in candidates:
        if exe and os.path.basename(exe).lower() == "brave.exe" and os.path.isfile(exe):
            return exe
    return None


def write_file(path, data):
    # Write to a temporary file first, then swap it in, so a failed save never leaves a half-written file.
    tmp = path + ".saving"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    threading.Thread(target=watch_for_idle, args=(server,), daemon=True).start()
    print(f"Column TXT Viewer & Editor is running at http://127.0.0.1:{PORT}/  (it stops by itself when the app is closed)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
