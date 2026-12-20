"""Opens a .txt file in Column TXT Viewer & Editor. Windows runs this for "Open with" and double-clicks.

It makes sure the local server is running, hands it the file, and opens the app window on that file.
Saving then writes straight back to the same file.
"""
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request

PORT = 8765
HERE = os.path.dirname(os.path.abspath(__file__))
URL = f"http://127.0.0.1:{PORT}/"
HEADERS = {"X-Column-Reader": "1"}
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def read_version():
    with open(os.path.join(HERE, "server.py"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("VERSION ="):
                return line.split('"')[1]
    return ""


def server_state():
    try:
        req = urllib.request.Request(URL + "api/ping", headers=HEADERS)
        with urllib.request.urlopen(req, timeout=2) as r:
            info = json.load(r)
        same = info.get("version") == read_version() and os.path.normcase(info.get("root", "")) == os.path.normcase(HERE)
        return "ours" if same else "other"
    except urllib.error.HTTPError:
        return "other"
    except Exception:
        return "none"


def ensure_server():
    state = server_state()
    if state == "ours":
        return
    if state == "other":
        # An older server is running: let the launcher replace it (without opening a window).
        subprocess.run(["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass",
                        "-File", os.path.join(HERE, "launch.ps1"), "-NoBrowser"], creationflags=NO_WINDOW)
    else:
        exe = sys.executable
        windowless = os.path.join(os.path.dirname(exe), "pythonw.exe")
        if os.path.exists(windowless):
            exe = windowless
        subprocess.Popen([exe, os.path.join(HERE, "server.py"), str(PORT)], cwd=HERE, creationflags=NO_WINDOW,
                         close_fds=True)
    for _ in range(40):
        if server_state() == "ours":
            return
        time.sleep(0.25)


def default_browser():
    """Path of the default browser, if it is one that can open an app window (Chrome, Edge, Brave...)."""
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice") as k:
            prog_id = winreg.QueryValueEx(k, "ProgId")[0]
        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, prog_id + r"\shell\open\command") as k:
            command = winreg.QueryValueEx(k, "")[0]
        exe = command.split('"')[1] if command.startswith('"') else command.split()[0]
        if os.path.basename(exe).lower() in ("chrome.exe", "msedge.exe", "brave.exe", "vivaldi.exe", "opera.exe", "launcher.exe"):
            return exe
    except Exception:
        pass
    return None


def focus_app_window():
    """Bring the open app window to the front (Windows only)."""
    try:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        found = []

        @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        def visit(hwnd, _):
            if user32.IsWindowVisible(hwnd):
                n = user32.GetWindowTextLengthW(hwnd)
                buf = ctypes.create_unicode_buffer(n + 1)
                user32.GetWindowTextW(hwnd, buf, n + 1)
                if "Column TXT Viewer & Editor" in buf.value:
                    found.append(hwnd)
            return True

        user32.EnumWindows(visit, 0)
        if found:
            hwnd = found[0]
            if user32.IsIconic(hwnd):
                user32.ShowWindow(hwnd, 9)  # restore if minimised
            user32.SetForegroundWindow(hwnd)
    except Exception:
        pass


def app_ids():
    """Chrome/Edge/Brave name an installed web app after a hash of its address (its manifest id)."""
    import hashlib
    ids = []
    for host in ("127.0.0.1", "localhost"):
        digest = hashlib.sha256(f"http://{host}:{PORT}/".encode()).hexdigest()[:32]
        ids.append("".join(chr(ord("a") + int(c, 16)) for c in digest))
    return ids


def browser_user_data(exe):
    """Where a Chromium browser keeps its profiles, from its program path (Vendor/Product/Application/x.exe)."""
    app_dir = os.path.dirname(exe)
    if os.path.basename(app_dir).lower() != "application":
        return []
    product = os.path.dirname(app_dir)
    found = [os.path.join(product, "User Data")]
    for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), os.environ.get("LOCALAPPDATA")):
        if base and os.path.normcase(product).startswith(os.path.normcase(base) + os.sep):
            found.append(os.path.join(os.environ.get("LOCALAPPDATA", ""), product[len(base) + 1:], "User Data"))
    return [d for d in found if os.path.isdir(d)]


def find_installed_app():
    """The installed app in the default browser, found directly in the browser's profiles."""
    exe = default_browser()
    if not exe or not os.path.exists(exe):
        return None
    for user_data in browser_user_data(exe):
        try:
            profiles = sorted(os.listdir(user_data), key=lambda n: (n != "Default", n))
        except OSError:
            continue
        for profile in profiles:
            for app_id in app_ids():
                if os.path.isdir(os.path.join(user_data, profile, "Web Applications", "_crx_" + app_id)):
                    return '"%s" --profile-directory="%s" --app-id=%s' % (exe, profile, app_id)
    return None


def installed_app_command():
    """The browser's launch command for the installed app, if it was installed from the browser."""
    command = find_installed_app()
    if command:
        return command
    try:
        with open(os.path.join(HERE, "pwa.json"), encoding="utf-8-sig") as f:
            info = json.load(f)
        if info.get("target") and os.path.exists(info["target"]) and app_still_installed(info.get("args", "")):
            # Passed to Windows as one command line, exactly as the browser's own shortcut has it.
            return '"%s" %s' % (info["target"], info.get("args", ""))
    except Exception:
        pass
    return None


def app_still_installed(args):
    """Chrome/Edge/Brave keep a "Web Applications\\_crx_<app id>" folder for each installed app."""
    import glob
    import re
    m = re.search(r"--app-id=(\w+)", args)
    if not m:
        return False
    local = os.environ.get("LOCALAPPDATA", "")
    pattern = os.path.join(local, "*", "*", "User Data", "*", "Web Applications", "_crx_" + m.group(1))
    pattern2 = os.path.join(local, "*", "User Data", "*", "Web Applications", "_crx_" + m.group(1))
    return bool(glob.glob(pattern) or glob.glob(pattern2))


def open_app(url):
    command = installed_app_command()
    if command:
        subprocess.Popen(command, close_fds=True)  # opens the installed app (tabs in the title bar)
        return
    browser = default_browser()
    if browser and os.path.exists(browser):
        subprocess.Popen([browser, f"--app={url}"], close_fds=True)
    else:
        os.startfile(url)


def main():
    path = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else ""
    ensure_server()
    if path:
        # The server hands the file to the app window: the one already open, or the next one to start.
        req = urllib.request.Request(URL + "api/register?path=" + urllib.parse.quote(path), data=b"",
                                     headers=HEADERS, method="POST")
        with urllib.request.urlopen(req, timeout=5) as r:
            info = json.load(r)
        if info.get("appOpen"):
            focus_app_window()
            # Make sure an open window really took the file; otherwise open a new window for it.
            for _ in range(40):
                time.sleep(0.25)
                check = urllib.request.Request(URL + "api/taken?token=" + urllib.parse.quote(info["token"]), data=b"",
                                               headers=HEADERS, method="POST")
                with urllib.request.urlopen(check, timeout=5) as r:
                    if json.load(r).get("taken"):
                        return
    open_app(URL)


if __name__ == "__main__":
    main()
