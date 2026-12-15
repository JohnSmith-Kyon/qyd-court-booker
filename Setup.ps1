[CmdletBinding()]
param([switch]$WithAdb,[string]$FridaArchive='')
$ErrorActionPreference='Stop'
$taskRoot=$PSScriptRoot
$taskTools=Join-Path $taskRoot '.tools'
$taskDebugger=Join-Path $taskTools 'WMPFDebugger'
$taskRevision='9be0b2d0bd9875bd21a104a2279ad4304b46388b'
$taskArchiveHash='DB67A1D9CD2F6B24DF699406FADD6022571AD7C00E6C4782F634039DA7C0302C'
$taskNode=(Get-Command node.exe -ErrorAction Stop).Source
$taskMajor=[int]((& $taskNode -p "process.versions.node.split('.')[0]") | Select-Object -Last 1)
if ($taskMajor -lt 22) { throw 'Node.js 22 or later is required.' }
if ((& $taskNode -p "process.platform + '/' + process.arch") -ne 'win32/x64') { throw 'The prepared debugger supports Windows x64.' }
Push-Location -LiteralPath $taskRoot
try {
    & npm.cmd ci --ignore-scripts --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Node dependency installation failed.' }
    New-Item -ItemType Directory -Force -Path $taskTools | Out-Null
    $taskMarker=Join-Path $taskDebugger '.qyd-upstream-commit'
    if (-not (Test-Path -LiteralPath $taskMarker)) {
        if (Test-Path -LiteralPath $taskDebugger) { throw 'Unrecognized debugger directory; inspect .tools/WMPFDebugger before setup.' }
        & git clone --no-checkout --filter=blob:none https://github.com/evi0s/WMPFDebugger.git $taskDebugger
        if ($LASTEXITCODE -ne 0) { throw 'Debugger source download failed.' }
        & git -C $taskDebugger checkout --detach $taskRevision
        if ($LASTEXITCODE -ne 0) { throw 'Pinned debugger revision could not be checked out.' }
        $taskActual=& git -C $taskDebugger rev-parse HEAD
        if ($taskActual -ne $taskRevision) { throw 'Debugger revision mismatch.' }
        Set-Content -LiteralPath $taskMarker -Value $taskRevision -Encoding ascii
    }
    if ((Get-Content -LiteralPath $taskMarker -Raw).Trim() -ne $taskRevision) { throw 'Debugger revision mismatch.' }
    $taskSource=Join-Path $taskDebugger 'src\index.ts'
    $taskText=Get-Content -LiteralPath $taskSource -Raw
    $taskText=$taskText.Replace('new WebSocketServer({ port:', 'new WebSocketServer({ host: "127.0.0.1", port:')
    if ([regex]::Matches($taskText,'new WebSocketServer\(\{ host: "127\.0\.0\.1", port:').Count -ne 2) { throw 'Expected two loopback debugger listeners.' }
    [IO.File]::WriteAllText($taskSource,$taskText,(New-Object Text.UTF8Encoding($false)))
    $taskDownloaded=$false
    if (-not $FridaArchive) {
        $FridaArchive=Join-Path $taskTools 'frida-prebuilt.tar.gz'
        & curl.exe -L --fail --show-error --output $FridaArchive https://github.com/frida/frida/releases/download/17.18.0/frida-v17.18.0-napi-v8-win32-x64.tar.gz
        if ($LASTEXITCODE -ne 0) { throw 'Official Frida download failed. Retry with -FridaArchive and a verified local archive.' }
        $taskDownloaded=$true
    }
    if ((Get-FileHash -LiteralPath $FridaArchive -Algorithm SHA256).Hash -ne $taskArchiveHash) { throw 'Frida archive SHA-256 mismatch.' }
    & tar.exe -xzf $FridaArchive -C (Join-Path $taskRoot 'node_modules\frida')
    if ($LASTEXITCODE -ne 0) { throw 'Frida extraction failed.' }
    & $taskNode --input-type=module -e "await import('frida'); await import('tsx'); console.log('Debugger dependencies verified.');"
    if ($LASTEXITCODE -ne 0) { throw 'Debugger dependency verification failed.' }
    if ($taskDownloaded) { Remove-Item -LiteralPath $FridaArchive }
    if ($WithAdb) {
        $taskPython=Join-Path $taskRoot '.venv\Scripts\python.exe'
        if (-not (Test-Path -LiteralPath $taskPython)) {
            & py -3 -m venv (Join-Path $taskRoot '.venv')
            if ($LASTEXITCODE -ne 0) { throw 'Python 3.11+ is required.' }
        }
        & $taskPython -m pip install -r (Join-Path $taskRoot 'adb\requirements.txt')
        if ($LASTEXITCODE -ne 0) { throw 'ADB dependencies could not be installed.' }
    }
    Write-Host 'Setup complete. Use Start.cmd for Windows WeChat or adb\Start.cmd for Android.'
} finally { Pop-Location }
