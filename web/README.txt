# Column TXT Viewer & Editor — private Windows app

## Start it
1. Extract this folder somewhere convenient (for example, Documents).
2. Double-click **Start Column TXT Viewer and Editor.bat** once. It starts a small hidden local server and opens the app in its own window.
3. From then on, start the app from the Windows Start menu: search for **Column TXT Viewer & Editor**. That shortcut starts the server and the app together.

The server has no window. It closes by itself a few seconds after you close the app. It needs Python 3 (python.org).
If you installed the app earlier from the browser, its old Start menu entry does not start the server; use **Column TXT Viewer & Editor** instead (you can uninstall or unpin the old one).
To stop the server by hand, run **Stop server.bat**.
If the app window was opened without the server (for example from a taskbar pin, or the browser's own app list), the app notices: Recent files offers **Start it now**, and Open/Save start the server for you. The browser may ask once whether to open Column TXT Viewer & Editor; tick "Always allow" to skip that next time.

## Open .txt files with it from Windows
Running the launcher once also registers the app with Windows as a program for plain text documents (for your user only): .txt, .md, .log, .csv, .json, .xml, .ini, .yaml, subtitles and similar, plus anything else Windows considers text. It is only added to the Open with list; your default apps don't change. Code, script and program files (.bat, .cmd, .ps1, .vbs, .js, .py, .html, .c, .php and similar) are left out so Windows keeps running or opening them as before; running the launcher also removes those entries if an older version added them. You can still open them from the app's + menu or by dragging them in.
- Right-click any text file → **Open with** → **Column TXT Viewer & Editor**.
- To make it the default for all .txt files: right-click a .txt file → **Open with** → **Choose another app** → pick **Column TXT Viewer & Editor** → **Always**. (Or Settings → Apps → Default apps → Column TXT Viewer & Editor.) Windows only lets you, not programs, make this choice.
- Files opened this way save straight back to the same file with Save / Ctrl+S.
- If the app is already open, the file opens as a new tab in that window.

## Tabs
- Every file you open gets its own tab in the bar at the very top. Click a tab to switch; each tab keeps its own text, unsaved changes (●), column breaks, widths, undo history, cursor and scroll position.
- Click a tab's ✕ (or middle-click the tab) to close it; you are asked first if it has unsaved changes. **+** opens a menu: **New file**, **Open file…** (Ctrl+O), and **Recent files ›** with the last 15 files you opened or saved. Picking a file that is already open switches to its tab; a file that was moved or deleted shows as not found. **Clear recent files** empties the list. Files you drag into the window are remembered too (marked "dragged in"), and Save writes back to them, as long as the browser's file access is on: in Brave, open brave://flags, search for "File System Access API", set it to Enabled and relaunch Brave. The browser asks once per file before the app may save to it. While that setting is off, an **Enable file access** button in the controls bar copies the setting's address and opens a new Brave window: press Ctrl+V and Enter there, set it to Enabled and click Relaunch. When no file is open, the + menu also offers **Reopen files from last session (N)**, which opens the files that were open last time (dragged-in files included), in the same tab order, with the same tab active. Brave may ask again for permission to each dragged-in file. Recent files reopen ready to save in place. The list is kept in your user AppData folder (or, in Chrome/Edge, in the browser). Ctrl+PageDown / Ctrl+PageUp switch to the next / previous tab.
- Drag a tab left or right to move it; it swaps places with the tabs it passes.
- Opening a file reuses an untouched empty tab instead of adding another one.
- Right-click a tab → **Reset all view settings for this file** puts its column widths, word wrap (toolbar and per column), typeface, font size, gap, max column width and scroll position back to the defaults. Column breaks are kept.
- In the normal app window the tabs sit just below the Windows title bar, which is colored to match the app. To have the tabs drawn inside the title bar itself, install the app from Chrome or Edge (next section); after that, the launcher and Start menu shortcut open the installed app. In the installed app, click the small ^ button at the top right of its title bar once: the browser's title bar goes away, the tabs (with the app name on the left) become the title bar, and the browser remembers this for next time. The browser does not let a web app turn this on by itself.

## Install it as an app
- **Chrome / Edge:** open the local page, then use the install icon in the address bar or the browser menu → **Install Column TXT Viewer & Editor** / **Apps → Install this site as an app**.
- Some browsers also show an **Install app** button in the reader toolbar.

Installing from the browser is optional: the **Column TXT Viewer & Editor** Start menu shortcut already opens the app in its own window and also starts the server. Once installed, run the launcher again; it then opens the installed app (tabs in the title bar) and still starts the server.

## Privacy and offline use
- The server binds only to `127.0.0.1` (your own computer); it is not exposed to your local network or published online.
- The app shell is cached for offline loading after the first successful visit.
- TXT contents are read in your browser and are **never uploaded**. The app only writes text when you press Save.
- Display preferences and per-column widths are saved in this browser's local storage.
- To close the app completely, just close its window; the server stops by itself.

## Notes
This package contains the original reader features: open or drop a TXT file, continuous newspaper-style columns, per-column drag resizing with a hover-to-reset circular control, a word-wrap toggle, horizontal navigation, adjustable maximum width/font/gap, and a dark theme. The toolbar scrolls sideways (mouse wheel or touchpad swipe over it) when the window is narrow.


Remembered per file: when you reopen a file with the same name, the reader restores its typeface, font size, widths, gap, word wrap (including per-column wrap and manual column widths) and your exact scroll position. The file text itself is never stored. Per-column widths, wrapping and scroll position are only restored if the file size is unchanged.


## Editing and saving
- Click anywhere in the text to edit that column. Click outside it or press Esc to finish; the columns re-flow.
- **Save** (or Ctrl+S) writes straight back to the file you opened, in any browser. Open files with **+ → Open file…** (or Ctrl+O): in Chrome/Edge the browser asks for permission the first time; in other browsers (such as Firefox) the launcher's server shows the normal Windows Open and Save dialogs. If Save ever downloads instead, the bottom bar says why. **Save as…** (Ctrl+Shift+S) saves a copy. Only if the app was opened without the launcher does Save fall back to downloading the file.
- For safety, the server only answers this computer, only takes requests from the app's own page, and only writes to files you picked in its Open or Save dialog.
- The file's original line endings (Windows CRLF or LF) are kept. A ● before the file name means there are unsaved changes, and the browser warns before closing.
- **+ → New file** starts an empty file.
- **Undo / redo text:** Ctrl+Z undoes, Ctrl+Y (or Ctrl+Shift+Z) redoes. This covers text changes only: typing, deleting or replacing a selection. While a column is open for editing, Ctrl+Z first undoes the typing in that column.
- **Undo / redo view changes:** the ↶ and ↷ buttons at the left of the tab bar undo and redo view changes only: font size, typeface, gap, max column width, word wrap, column widths, per-column wrapping and column breaks. Hover over them to see which change they will undo or redo. Each tab has its own history.
- Each column shows its number, centered, in the strip below it.
- Press and drag to select text, across as many columns as you like (drag near the left or right edge to scroll). Ctrl+C copies the exact text, Ctrl+X cuts, Delete or Backspace removes it, and typing replaces it. Ctrl+A selects everything. A plain click still starts editing.
- The bottom bar shows, at the right, the file line number under the mouse pointer, and the line and column of the text cursor (it stays shown while you scroll, and after you finish editing).
- A column that holds only blank lines is hidden and the next column moves into its place. Column numbers stay the same, so you may see 2 followed by 4.

## Controls bar
- The controls bar hides itself while you read. Move the mouse to the top edge of the text, just below the tabs, and it slides back in over the text (the text does not move). It hides again shortly after the mouse leaves it. It stays visible when no file is open.

- **Clean view** (next to Typeface) hides everything but the text: column numbers, column dividers, the round column buttons, break lines, the scrollbar and the bottom info bar. Nothing moves: those parts just become invisible. Scrolling still works with the wheel, touchpad or arrow keys. Click it again to bring everything back. The app always starts with it off.

## Font size
- Pinch or spread on the touchpad or the touch screen, or hold Ctrl and use the mouse wheel, to change the font size (the page itself never zooms). The A− / A+ buttons and Font slider still work too.
- Right-click A− or A+ to choose how much each step changes the font size: 0.25, 0.5 or 1 px (default). Pinch and Ctrl+wheel use the same step.
- Right-click anywhere else on the control bar for a slider that makes the control bar and the scrollbar more transparent.

## Column breaks
- Right-click a spot in the text (also while editing) for two choices: **Break column at beginning of line** starts a new column at the start of that line, and **Break column here** starts it at that spot (it snaps to the start of the word). While editing, Ctrl+Enter inserts a break at the cursor.
- Hold down the round ↺ button on any column for a moment to reset every column to automatic width. Hold the ↩ wrap button to make every column follow the toolbar Word wrap setting again. A short click still affects only that column.
- A dashed line marks each break. Hover over it and click its round ✕ button to remove that break, or hold the ✕ to remove every break. The ↶ button in the tab bar undoes a break change.
- The **Auto break…** button in the control bar scans the file and starts a new column at every line that looks like a header: Markdown headings (# …), lines underlined with === or ---, Chapter / Part / Section … lines, numbered headings (1. Introduction), short ALL-CAPS lines, and short title-like lines standing on their own. Ctrl+Z removes them all at once.
- Breaks are visual only: they are not written into the TXT file. They are remembered for the file with your other per-file settings, move along with your edits, and come back when you reopen the saved file.
