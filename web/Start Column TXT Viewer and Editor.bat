@echo off
rem Starts Column TXT Viewer & Editor: a hidden local server (it closes by itself when the app closes) and the app.
rem It also adds a "Column TXT Viewer & Editor" Start menu shortcut that does the same.
powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0launch.ps1"
