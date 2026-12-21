# Starts the Column TXT Viewer & Editor local server (hidden, no window) and opens the app in its own window.
# The server closes itself a few seconds after the app window is closed.
# Also adds a "Column TXT Viewer & Editor" Start menu shortcut that does all of this in one click.
param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$port = 8765
$dir = $PSScriptRoot
$url = "http://127.0.0.1:$port/"

$version = '2026.12.18-187'
function Test-Server {
  # 'ours' only if this exact version of the server is running from this folder; anything else gets replaced.
  try {
    $r = Invoke-RestMethod -UseBasicParsing -Headers @{ 'X-Column-Reader' = '1' } "$($url)api/ping" -TimeoutSec 2
    if ($r.version -eq $version -and $r.root -eq $dir) { return 'ours' } else { return 'other' }
  } catch {
    if ($_.Exception.Response) { return 'other' } else { return 'none' }
  }
}

# Python: prefer the windowless pythonw / pyw so no console window stays open.
$exe = $null
foreach ($name in 'pyw', 'pythonw', 'py', 'python') {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($cmd) { $exe = $cmd.Source; break }
}
if (-not $exe) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show('Python was not found. Install Python 3 from python.org, then start Column TXT Viewer & Editor again.', 'Column TXT Viewer & Editor') | Out-Null
  exit 1
}

$state = Test-Server
if ($state -eq 'other') {
  # An old version of the server (or something else) is using the port: stop it.
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 1
  $state = 'none'
}
if ($state -eq 'none') {
  Start-Process -FilePath $exe -ArgumentList "`"$dir\server.py`" $port" -WorkingDirectory $dir -WindowStyle Hidden
  for ($i = 0; $i -lt 20 -and (Test-Server) -ne 'ours'; $i++) { Start-Sleep -Milliseconds 500 }
}

# An earlier version started the server with Windows; that is no longer needed.
$oldAutostart = Join-Path ([Environment]::GetFolderPath('Startup')) 'Column TXT Reader server.lnk'
if (Test-Path -LiteralPath $oldAutostart) { Remove-Item -LiteralPath $oldAutostart -Force -ErrorAction SilentlyContinue }

# If the app was installed from the browser (Chrome/Edge "Install app"), remember how the browser launches it,
# and point its Start menu / desktop shortcuts here, so they start the server too. The installed app shows the
# file tabs inside the window's title bar.
$pwaFile = Join-Path $dir 'pwa.json'
function Test-AppInstalled($arguments) {
  if ($arguments -notmatch '--app-id=(\w+)') { return $false }
  $id = $Matches[1]
  $roots = @(Get-ChildItem -Path $env:LOCALAPPDATA -Directory -ErrorAction SilentlyContinue)
  foreach ($r in $roots) {
    foreach ($ud in @(Join-Path $r.FullName 'User Data') + @(Get-ChildItem -Path $r.FullName -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'User Data' })) {
      if (Test-Path -LiteralPath $ud) {
        if (Get-ChildItem -Path $ud -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName "Web Applications\_crx_$id") }) { return $true }
      }
    }
  }
  return $false
}
try {
  $shell = New-Object -ComObject WScript.Shell
  $places = @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))
  foreach ($lnkFile in (Get-ChildItem -Path $places -Filter 'Column TXT*.lnk' -Recurse -ErrorAction SilentlyContinue)) {
    $l = $shell.CreateShortcut($lnkFile.FullName)
    if ($l.Arguments -match '--app-id=') {
      @{ target = $l.TargetPath; args = $l.Arguments } | ConvertTo-Json | Set-Content -LiteralPath $pwaFile -Encoding UTF8
      if ($lnkFile.DirectoryName -ne [Environment]::GetFolderPath('Programs')) {
        $l.TargetPath = (Get-Command powershell).Source
        $l.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$dir\launch.ps1`""
        $l.WorkingDirectory = $dir
        $l.WindowStyle = 7
        $l.Save()
      }
    }
  }
} catch { }
# Default browser (used to find the installed app and to open the app window).
$browser = $null
try {
  $progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' -ErrorAction Stop).ProgId
  $command = (Get-ItemProperty "Registry::HKEY_CLASSES_ROOT\$progId\shell\open\command" -ErrorAction Stop).'(default)'
  if ($command -match '^\s*"([^"]+)"') { $browser = $Matches[1] } elseif ($command -match '^\s*(\S+)') { $browser = $Matches[1] }
} catch { }

# Find the installed app directly in the default browser's profiles: the browser names it after a hash of
# the app's address, so this works even if its own Start menu shortcut was replaced or removed.
function Get-AppId($address) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $bytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($address))
  -join ($bytes[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })
}
function Find-InstalledApp {
  if (-not $browser -or -not (Test-Path -LiteralPath $browser)) { return $null }
  $appDir = Split-Path $browser -Parent
  if ((Split-Path $appDir -Leaf) -ne 'Application') { return $null }
  $product = Split-Path $appDir -Parent
  $userDataDirs = @(Join-Path $product 'User Data')
  foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)) {
    if ($base -and $product.StartsWith($base + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
      $userDataDirs += Join-Path $env:LOCALAPPDATA (Join-Path $product.Substring($base.Length + 1) 'User Data')
    }
  }
  $ids = @("http://127.0.0.1:$port/", "http://localhost:$port/") | ForEach-Object { Get-AppId $_ }
  foreach ($ud in $userDataDirs) {
    if (-not (Test-Path -LiteralPath $ud)) { continue }
    $profiles = Get-ChildItem -LiteralPath $ud -Directory -ErrorAction SilentlyContinue | Sort-Object { $_.Name -ne 'Default' }, Name
    foreach ($p in $profiles) {
      foreach ($id in $ids) {
        if (Test-Path -LiteralPath (Join-Path $p.FullName "Web Applications\_crx_$id")) {
          return @{ target = $browser; args = "--profile-directory=`"$($p.Name)`" --app-id=$id" }
        }
      }
    }
  }
  return $null
}
try {
  $found = Find-InstalledApp
  if ($found) { $found | ConvertTo-Json | Set-Content -LiteralPath $pwaFile -Encoding UTF8 }
} catch { }
$pwa = $null
if (Test-Path -LiteralPath $pwaFile) {
  try { $pwa = Get-Content -LiteralPath $pwaFile -Raw | ConvertFrom-Json } catch { }
  if (-not $pwa -or -not (Test-Path -LiteralPath $pwa.target) -or -not (Test-AppInstalled $pwa.args)) {
    $pwa = $null
    Remove-Item -LiteralPath $pwaFile -Force -ErrorAction SilentlyContinue
  }
}

# Start menu shortcut that starts the server and opens the app together.
try {
  $shell = New-Object -ComObject WScript.Shell
  $programs = [Environment]::GetFolderPath('Programs')
  $oldLink = Join-Path $programs 'Column TXT Editor.lnk'   # name used by an earlier version
  if (Test-Path -LiteralPath $oldLink) { Remove-Item -LiteralPath $oldLink -Force -ErrorAction SilentlyContinue }
  $link = $shell.CreateShortcut((Join-Path $programs 'Column TXT Viewer & Editor.lnk'))
  $link.TargetPath = (Get-Command powershell).Source
  $link.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$dir\launch.ps1`""
  $link.WorkingDirectory = $dir
  $link.WindowStyle = 7
  $link.IconLocation = "$dir\icon.ico"
  $link.Description = 'Column TXT Viewer & Editor'
  $link.Save()
} catch { }

# Register with Windows as an app for .txt files, so it appears in "Open with" and in
# Settings > Apps > Default apps (for this user only; no administrator rights needed).
try {
  $name = 'Column TXT Viewer & Editor'
  $progId = 'ColumnTxtViewerEditor.txt'
  $opener = $exe
  foreach ($n in 'pyw', 'pythonw') { $c = Get-Command $n -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $opener = $c.Source; break } }
  function Set-RegValue($path, $valueName, $value) {
    if (-not (Test-Path -LiteralPath $path)) { New-Item -Path $path -Force | Out-Null }
    if ($valueName) { New-ItemProperty -LiteralPath $path -Name $valueName -Value $value -PropertyType String -Force | Out-Null }
    else { Set-Item -LiteralPath $path -Value $value }
  }
  $classes = 'HKCU:\Software\Classes'
  Set-RegValue "$classes\$progId" $null 'Text Document'
  Set-RegValue "$classes\$progId" 'FriendlyTypeName' 'Text Document'
  Set-RegValue "$classes\$progId\DefaultIcon" $null "$dir\icon.ico"
  Set-RegValue "$classes\$progId\Application" 'ApplicationName' $name
  Set-RegValue "$classes\$progId\Application" 'ApplicationIcon' "$dir\icon.ico"
  Set-RegValue "$classes\$progId\shell\open" 'FriendlyAppName' $name
  Set-RegValue "$classes\$progId\shell\open\command" $null "`"$opener`" `"$dir\open_with.pyw`" `"%1`""
  # Offer the app in "Open with" for text files of every kind: everything Windows sees as text, plus common
  # text formats (this only adds the app to the list; it never changes which app opens a file by default).
  # Only plain document types. Code, script and program types (.bat, .ps1, .js, .py, .html, .c ...) are left out on
  # purpose: offering a text app for them makes Windows drop or re-ask their default app.
  $textExts = '.txt .text .md .markdown .log .csv .tsv .json .jsonl .xml .yaml .yml .ini .cfg .conf .config .toml .env .properties .tex .bib .srt .vtt .sub .nfo .diz .asc .rst .adoc .org .gitignore .gitattributes .editorconfig .lst .out .err .diff .patch' -split ' '
  # Undo what an earlier version registered for those types.
  $skipExts = '.bat .cmd .ps1 .psm1 .vbs .js .mjs .cjs .reg .inf .py .pyw .html .htm .sh .bash .css .scss .ts .tsx .jsx .rb .php .java .kt .c .h .cpp .hpp .cc .cs .go .rs .swift .sql .lua .pl .r .dat .vbe .jse .wsf .wsh .psd1 .ps1xml .msc .scr .hta' -split ' '
  $fileExts = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts'
  foreach ($ext in $skipExts) {
    foreach ($k in "$classes\$ext\OpenWithProgids", "$fileExts\$ext\OpenWithProgids") {
      if (Test-Path -LiteralPath $k) {
        Remove-ItemProperty -LiteralPath $k -Name $progId -ErrorAction SilentlyContinue
        $item = Get-Item -LiteralPath $k -ErrorAction SilentlyContinue
        if ($item -and $item.ValueCount -eq 0 -and $item.SubKeyCount -eq 0) { Remove-Item -LiteralPath $k -ErrorAction SilentlyContinue }
      }
    }
    $item = Get-Item -LiteralPath "$classes\$ext" -ErrorAction SilentlyContinue
    if ($item -and $item.ValueCount -eq 0 -and $item.SubKeyCount -eq 0) { Remove-Item -LiteralPath "$classes\$ext" -ErrorAction SilentlyContinue }
    $uc = "$fileExts\$ext\UserChoice"
    if ((Get-ItemProperty -LiteralPath $uc -Name ProgId -ErrorAction SilentlyContinue).ProgId -eq $progId) { Remove-Item -LiteralPath $uc -Force -ErrorAction SilentlyContinue }
    Remove-ItemProperty -LiteralPath "HKCU:\Software\ColumnTxtViewerEditor\Capabilities\FileAssociations" -Name $ext -ErrorAction SilentlyContinue
  }
  foreach ($ext in $textExts) { Set-RegValue "$classes\$ext\OpenWithProgids" $progId '' }
  Set-RegValue "$classes\SystemFileAssociations\text\OpenWithProgids" $progId ''
  # "column-txt-viewer:start" link: lets the app window start this server when it was opened without it.
  Set-RegValue "$classes\column-txt-viewer" $null 'URL:Column TXT Viewer & Editor'
  Set-RegValue "$classes\column-txt-viewer" 'URL Protocol' ''
  Set-RegValue "$classes\column-txt-viewer\DefaultIcon" $null "$dir\icon.ico"
  Set-RegValue "$classes\column-txt-viewer\shell\open\command" $null "`"$((Get-Command powershell).Source)`" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$dir\launch.ps1`" -NoBrowser"
  $caps = 'HKCU:\Software\ColumnTxtViewerEditor\Capabilities'
  Set-RegValue $caps 'ApplicationName' $name
  Set-RegValue $caps 'ApplicationDescription' 'View and edit plain-text files in columns.'
  Set-RegValue $caps 'ApplicationIcon' "$dir\icon.ico"
  foreach ($ext in $textExts) { Set-RegValue "$caps\FileAssociations" $ext $progId }
  Set-RegValue 'HKCU:\Software\RegisteredApplications' $name 'Software\ColumnTxtViewerEditor\Capabilities'
  # Tell Explorer that file associations changed.
  Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);' -ErrorAction SilentlyContinue
  [Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
} catch { }

if ($NoBrowser) { exit 0 }
if ($pwa) { Start-Process -FilePath $pwa.target -ArgumentList $pwa.args; exit 0 }
if ($browser -and (Test-Path -LiteralPath $browser) -and ((Split-Path $browser -Leaf) -match '^(chrome|msedge|brave|vivaldi|opera|launcher)\.exe$')) {
  Start-Process -FilePath $browser -ArgumentList "--app=$url"
} else {
  Start-Process $url
}
