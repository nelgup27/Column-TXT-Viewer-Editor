# Makes the .msix package to upload to Microsoft Partner Center.
# Needs the three values from Partner Center > your app > Product management > Product identity.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$settingsFile = Join-Path $here 'package-settings.json'
$s = @{ PackageId = ''; Publisher = ''; PublisherName = ''; AppName = 'Column TXT Viewer & Editor'; Version = '1.0.0.0' }
if (Test-Path $settingsFile) {
  (Get-Content $settingsFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $s[$_.Name] = $_.Value }
}
function Ask($label, $current, $example) {
  $hint = if ($current) { " [$current]" } else { "  (e.g. $example)" }
  $v = Read-Host "$label$hint"
  if ([string]::IsNullOrWhiteSpace($v)) { return $current } else { return $v.Trim() }
}
Write-Host ''
Write-Host 'Column TXT Viewer & Editor - make the Microsoft Store package' -ForegroundColor Cyan
Write-Host 'Copy these from Partner Center > your app > Product management > Product identity.'
Write-Host 'Press Enter to keep the value in [brackets].'
Write-Host ''
$s.PackageId     = Ask 'Package/Identity/Name' $s.PackageId '12345YourName.ColumnTXTViewerEditor'
$s.Publisher     = Ask 'Package/Identity/Publisher' $s.Publisher 'CN=1A2B3C4D-1111-2222-3333-444455556666'
$s.PublisherName = Ask 'Package/Properties/PublisherDisplayName' $s.PublisherName 'Your Name'
$s.AppName       = Ask 'App name exactly as reserved' $s.AppName 'Column TXT Viewer & Editor'
$s.Version       = Ask 'Version (raise it for every update, last number stays 0)' $s.Version '1.0.0.0'
if (-not $s.PackageId -or -not $s.Publisher -or -not $s.PublisherName) { throw 'All three Partner Center values are needed.' }
if ($s.Publisher -notmatch '^CN=') { $s.Publisher = 'CN=' + $s.Publisher }
if ($s.Version -notmatch '^\d+\.\d+\.\d+\.0$') { throw 'Version must look like 1.0.0.0 (four numbers, the last one 0).' }
$s | ConvertTo-Json | Set-Content $settingsFile -Encoding UTF8

function Esc($t) { [System.Security.SecurityElement]::Escape($t) }
$xml = Get-Content (Join-Path $here 'AppxManifest.template.xml') -Raw
$xml = $xml.Replace('{{PACKAGE_ID}}', (Esc $s.PackageId)).Replace('{{PUBLISHER_ID}}', (Esc $s.Publisher)).
  Replace('{{PUBLISHER_NAME}}', (Esc $s.PublisherName)).Replace('{{APP_NAME}}', (Esc $s.AppName)).Replace('{{VERSION}}', $s.Version)
$files = Join-Path $here 'files'
[System.IO.File]::WriteAllText((Join-Path $files 'AppxManifest.xml'), $xml, (New-Object System.Text.UTF8Encoding($false)))

# MakeAppx comes with the Windows SDK (also installed with Visual Studio / Build Tools for Rust).
$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$makeappx = Get-ChildItem $kits -Recurse -Filter makeappx.exe -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match '\\x64\\' } | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) {
  Write-Host ''
  Write-Host 'MakeAppx.exe (part of the Windows SDK) was not found.' -ForegroundColor Yellow
  Write-Host 'Install it with this command in a terminal, then run this again:'
  Write-Host '  winget install --id Microsoft.WindowsSDK.10.0.26100 -e'
  exit 1
}
# One package per processor: x64 from "files", and ARM64 from "files-arm64" when that folder has
# ColumnTxtViewer.exe (from the windows-arm64 zip). Upload every .msix made here to the same submission.
# MakePri (also in the Windows SDK) indexes the icon variants into resources.pri. Without that file
# Windows ignores the taskbar/Start icon sizes and the unplated versions, and draws the plain icon
# on a coloured square (your accent colour) instead.
$makepri = Get-ChildItem $kits -Recurse -Filter makepri.exe -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match '\\x64\\' } | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makepri) { throw 'MakePri.exe (part of the Windows SDK) was not found.' }
$priConfig = Join-Path $env:TEMP 'ctv-priconfig.xml'
& $makepri.FullName createconfig /cf $priConfig /dq en-US /pv 10.0.0 /o | Out-Null
if ($LASTEXITCODE -ne 0) { throw "MakePri createconfig failed (exit $LASTEXITCODE)." }

$made = @()
foreach ($arch in @('x64', 'arm64')) {
  $src = if ($arch -eq 'x64') { $files } else { Join-Path $here 'files-arm64' }
  if (-not (Test-Path (Join-Path $src 'ColumnTxtViewer.exe'))) {
    if ($arch -eq 'x64') { throw 'files\ColumnTxtViewer.exe is missing.' }
    Write-Host 'No ARM64 package: put the ARM64 ColumnTxtViewer.exe in "files-arm64" to make one.' -ForegroundColor Yellow
    continue
  }
  if ($arch -ne 'x64') {
    $stage = Join-Path $env:TEMP ('ctv-msix-' + $arch)
    if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
    New-Item -ItemType Directory $stage | Out-Null
    Copy-Item (Join-Path $src '*') $stage -Recurse
    Copy-Item (Join-Path $files 'Assets') $stage -Recurse -Force
    $archXml = $xml.Replace('ProcessorArchitecture="x64"', 'ProcessorArchitecture="' + $arch + '"')
    [System.IO.File]::WriteAllText((Join-Path $stage 'AppxManifest.xml'), $archXml, (New-Object System.Text.UTF8Encoding($false)))
    $src = $stage
  }
  & $makepri.FullName new /pr $src /cf $priConfig /mn (Join-Path $src 'AppxManifest.xml') /of (Join-Path $src 'resources.pri') /o | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "MakePri failed for $arch (exit $LASTEXITCODE)." }
  $out = Join-Path $here ("ColumnTxtViewer_" + $s.Version + "_" + $arch + ".msix")
  & $makeappx.FullName pack /d $src /p $out /o
  if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed for $arch (exit $LASTEXITCODE)." }
  $made += $out
}
Write-Host ''
foreach ($m in $made) { Write-Host "Done: $m" -ForegroundColor Green }
Write-Host 'Upload these files on the Packages page of your Partner Center submission (both in the same submission).'
