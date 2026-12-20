; Column TXT Viewer & Editor - Windows installer (NSIS 3)
; Build (Linux or Windows):
;   makensis -DVERSION=2026.12.18-181 -DEXE=<path to ColumnTxtViewer.exe> \
;            -DDLL=<path to WebView2Loader.dll> -DOUTFILE=<setup.exe> installer.nsi
; Installs for the current user only (no admin prompt) into %LOCALAPPDATA%\Programs.

Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!ifndef OUTFILE
  !define OUTFILE "ColumnTxtViewer-setup.exe"
!endif
!define APPNAME "Column TXT Viewer & Editor"
!define APPEXE "ColumnTxtViewer.exe"
!define PROGID "ColumnTxtViewer.Text"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ColumnTxtViewer"
!define CAPKEY "Software\ColumnTxtViewer\Capabilities"

; "&" is a keyboard-shortcut marker in Windows dialogs, so dialogs get "&&".
!define APPNAME_UI "Column TXT Viewer && Editor"
Name "${APPNAME}" "${APPNAME_UI}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Column TXT Viewer and Editor"
RequestExecutionLevel user
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} Setup"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "(c) 2026 nelgup27, MIT License"

!define MUI_ICON "..\src-tauri\icons\icon.ico"
!define MUI_UNICON "..\src-tauri\icons\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APPEXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APPNAME_UI} now"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "..\..\LICENSE"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Text file types offered under "Open with" (default apps are not changed).
!macro ForEachExt CMD
  !insertmacro ${CMD} ".txt"
  !insertmacro ${CMD} ".text"
  !insertmacro ${CMD} ".md"
  !insertmacro ${CMD} ".markdown"
  !insertmacro ${CMD} ".log"
  !insertmacro ${CMD} ".csv"
  !insertmacro ${CMD} ".tsv"
  !insertmacro ${CMD} ".json"
  !insertmacro ${CMD} ".xml"
  !insertmacro ${CMD} ".ini"
  !insertmacro ${CMD} ".cfg"
  !insertmacro ${CMD} ".conf"
  !insertmacro ${CMD} ".yaml"
  !insertmacro ${CMD} ".yml"
  !insertmacro ${CMD} ".srt"
  !insertmacro ${CMD} ".vtt"
  !insertmacro ${CMD} ".nfo"
!macroend
!macro AddExt EXT
  WriteRegStr HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\${APPEXE}\SupportedTypes" "${EXT}" ""
  WriteRegStr HKCU "${CAPKEY}\FileAssociations" "${EXT}" "${PROGID}"
!macroend
!macro DelExt EXT
  DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "${PROGID}"
!macroend

Section "${APPNAME_UI} (required)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "/oname=${APPEXE}" "${EXE}"
  File "/oname=WebView2Loader.dll" "${DLL}"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${APPEXE}"

  ; Open with registration
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "Text document"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\${APPEXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\${APPEXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\${APPEXE}" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\Applications\${APPEXE}\shell\open\command" "" '"$INSTDIR\${APPEXE}" "%1"'
  WriteRegStr HKCU "${CAPKEY}" "ApplicationName" "${APPNAME}"
  WriteRegStr HKCU "${CAPKEY}" "ApplicationDescription" "Read and edit text files in columns."
  WriteRegStr HKCU "Software\RegisteredApplications" "ColumnTxtViewer" "${CAPKEY}"
  !insertmacro ForEachExt AddExt

  ; Apps & features entry
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "nelgup27"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${APPEXE}"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "URLInfoAbout" "https://github.com/nelgup27/column-txt-viewer-editor"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Desktop shortcut" SecDesktop
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${APPEXE}"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "The app, a Start menu shortcut, and an entry under Open with for text files."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "Adds a shortcut to your desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
  ; The app needs Microsoft Edge WebView2 (built into Windows 11 and current Windows 10).
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  StrCmp $0 "" 0 done
  ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  StrCmp $0 "" 0 done
  MessageBox MB_YESNO|MB_ICONINFORMATION "${APPNAME} needs Microsoft Edge WebView2, which wasn't found on this PC.$\n$\nOpen the download page now? (You can finish installing either way.)" /SD IDNO IDNO done
  ExecShell "open" "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
  done:
FunctionEnd

Section "Uninstall"
  Delete "$INSTDIR\${APPEXE}"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  !insertmacro ForEachExt DelExt
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  DeleteRegKey HKCU "Software\Classes\Applications\${APPEXE}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "ColumnTxtViewer"
  DeleteRegKey HKCU "Software\ColumnTxtViewer"
  DeleteRegKey HKCU "${UNKEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; Your settings in %APPDATA%\com.columntxt.viewer are kept.
SectionEnd
