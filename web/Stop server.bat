@echo off
rem Stops the Column TXT Viewer & Editor server now (it also stops by itself when the app closes).
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Column TXT Reader server.lnk" >nul 2>nul
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
echo The Column TXT Viewer and Editor server is stopped.
pause
