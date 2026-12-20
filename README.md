# Column TXT Viewer & Editor

**A text viewer first, an editor second.**

Column TXT Viewer & Editor is an offline Windows app for *reading* plain-text files
comfortably. It lays a `.txt`, `.md`, `.log` or any other text file out in
newspaper-style columns, like the pages of a book, and you scroll sideways through
them. When you do need to change something, you can click and edit right where you
are, and save back to the same file.

Nothing is uploaded: files are read and written on your own computer.

![Reading a file in columns](docs/screenshots/1-reading-columns.png)

## Reading

- **Text in columns.** Long files flow down one column and on into the next, so wide
  screens are used for reading instead of empty space.
- **A view you control.** Drag column lines to resize them, set a maximum column width,
  gap, typeface and font size (touchpad pinch or Ctrl+wheel), and turn word wrap on or
  off for the whole file or for one column.
- **Columns where you want them.** Start a new column at any line, or automatically at
  every header (Auto break).
- **Your view is remembered** per file: widths, wrap, typeface, font size and scroll
  position. View changes have their own undo (Ctrl+Shift+Z / Ctrl+Shift+Y) and are
  never saved into your file.
- **Tabs** for several files, recent files, reopen last session, drag-and-drop, find,
  and go to line.
- Dark theme, Consolas by default, and a clean view (Ctrl+Tab) that hides column numbers,
  dividers and the info bar.

## Editing, when you need it

- **Click any line to edit it.** Typing past the bottom of a column flows into the next
  one. Save (Ctrl+S) writes back to the original file.
- **Column breaks and headers.** Right-click text for "Break column at beginning of line"
  and "Break column here", or use Ctrl+Enter / Ctrl+Shift+Enter. The Header menu keeps
  your own header styles, with auto numbering (`{n}`) and full-width fills.
- Find and replace, and the usual editor shortcuts.

| | |
|---|---|
| ![Editing with the control bar](docs/screenshots/2-editing-with-controls.png) | ![Right-click column breaks and headers](docs/screenshots/3-right-click-breaks-and-headers.png) |
| ![Header menu](docs/screenshots/4-header-menu.png) | ![App-wide settings](docs/screenshots/5-app-wide-settings.png) |

## Download

Get the Windows app from the [Releases](../../releases) page:

- **Installer:** run `ColumnTxtViewer-<version>-setup.exe`. It installs for your user
  only (no admin needed), adds a Start menu shortcut (and a desktop one if you tick it),
  lists the app under **Open with** for text files, and can be removed from
  **Settings → Apps**.
- **Portable zip:** extract it and run `ColumnTxtViewer.exe` (keep `WebView2Loader.dll`
  next to it).

Windows may show "Windows protected your PC" because the builds are not signed: click
**More info → Run anyway**.

It needs Microsoft Edge WebView2, which is already part of Windows 10 and 11.

### macOS and Linux (beta)

Mac and Linux versions are built automatically from the same code and attached to each
Release. They are **beta**: they haven't been tried on a real Mac or Linux PC yet, so
please [open an issue](../../issues) if something doesn't work.

- **macOS** (Apple Silicon and Intel, macOS 10.15 or later): open the `.dmg` and drag the
  app to Applications. The app is not signed by Apple, so the first time macOS will say it
  can't verify it. Click **Done**, then go to **System Settings → Privacy & Security**,
  scroll down and click **Open Anyway** (on older macOS you can right-click the app and
  choose **Open**). If macOS says the app "is damaged", run
  `xattr -cr "/Applications/Column TXT Viewer & Editor.app"` in Terminal once.
  Shortcuts use ⌘ where Windows uses Ctrl.
- **Linux** (x86_64): the `.AppImage` runs on most distributions: make it executable
  (`chmod +x`, or Properties → Allow executing) and double-click it. On Debian, Ubuntu and
  Mint you can install the `.deb` instead (`sudo apt install ./ColumnTxtViewer-…-beta.deb`),
  which also adds it to the app menu and to "Open With" for text files. It needs WebKitGTK
  4.1, which current distributions include.

## What's in this repository

| Folder | What it is |
|---|---|
| `web/` | The app itself: a single-page web app (`index.html`) plus an optional local Python helper (`server.py`) and Windows launcher that add native Open/Save dialogs, save in place, recent files and "Open with". See `web/README.txt`. |
| `desktop/` | The desktop app for Windows (plus macOS and Linux betas), built with [Tauri 2](https://tauri.app). The Rust side (`src-tauri/src/main.rs`) does the helper's work; `tools/make_desktop_page.py` turns `web/index.html` into the desktop page. `installer/` makes the setup .exe and `store-package/` makes the Microsoft Store `.msix`. |
| `store-pwa/` | `make_store_build.py`, which turns the web app into an installable PWA build for hosting or PWABuilder. |
| `tests/` | Headless Playwright scripts used while developing features. They are working notes rather than a maintained test suite, and some expect paths from the build machine. |
| `docs/` | Screenshots and Store listing images. |

## Running and building

**Web version (any OS with Python 3 and a Chromium browser):**

```sh
cd web
python server.py        # then open the address it prints
```

On Windows, double-click `web/Start Column TXT Viewer and Editor.bat` instead. You can
also open `web/index.html` directly in a browser; open and save then use the browser's
own file access.

**Desktop app (needs [Rust](https://rustup.rs) and the Tauri prerequisites):**

```sh
python3 desktop/tools/make_desktop_page.py web desktop/dist
cd desktop/src-tauri
cargo build --release
```

The exe is written to `desktop/src-tauri/target/release/ColumnTxtViewer.exe`.
Release builds are cross-compiled from Linux with the `x86_64-pc-windows-gnu` target
and `mingw-w64`.

**Installer:** with [NSIS](https://nsis.sourceforge.io) 3 installed (`apt install nsis`
works on Linux):

```sh
cd desktop/installer
makensis -DVERSION=<version> -DEXE=<path>/ColumnTxtViewer.exe -DDLL=<path>/WebView2Loader.dll \
         -DOUTFILE=ColumnTxtViewer-<version>-setup.exe installer.nsi
```

The macOS `.dmg` and Linux `.AppImage`/`.deb` are made by the
[Mac and Linux beta builds](.github/workflows/mac-linux-beta.yml) workflow on GitHub
Actions: it runs on pull requests (files kept on the run's page) and attaches the files
to a Release when one is published. To build them yourself on that system, run
`npx @tauri-apps/cli@2 build` in `desktop/src-tauri` after making the page; the
`tauri.macos.conf.json` and `tauri.linux.conf.json` files hold the per-system settings.

**Microsoft Store package:** copy the built exe and `WebView2Loader.dll` into
`desktop/store-package/files/`, then run `Make Store package.bat` on Windows (needs
MakeAppx from the Windows SDK) and enter the identity values from Partner Center.

## Privacy

The app works fully offline. File contents stay on your computer and are only written
when you press Save. The local helper listens on `127.0.0.1` only. View settings are
kept in the browser's local storage, or in `%APPDATA%\com.columntxt.viewer` for the
desktop app.

## License

[MIT](LICENSE) © 2026 nelgup27
