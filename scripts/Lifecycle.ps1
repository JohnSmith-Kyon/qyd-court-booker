# Shared lifecycle helpers for this project only.
$ErrorActionPreference='Stop'
function Get-QydListener([int]$Port) {
    @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}
function Assert-QydOwner([int]$Port,[string]$Source) {
    foreach ($taskListener in (Get-QydListener $Port)) {
        $taskProcess=Get-CimInstance Win32_Process -Filter "ProcessId=$($taskListener.OwningProcess)"
        if (-not $taskProcess -or -not $taskProcess.CommandLine -or $taskProcess.CommandLine.IndexOf($Source,[StringComparison]::OrdinalIgnoreCase) -lt 0) { throw "Port $Port is owned by another installation. Stop that installation before starting this one." }
    }
}
function Wait-QydService([string]$Url,[string]$App) {
    for ($taskAttempt=0;$taskAttempt -lt 40;$taskAttempt++) {
        try { $taskState=Invoke-RestMethod ($Url+'/api/state') -TimeoutSec 1; if ($taskState.app -eq $App) { return } } catch { }
        Start-Sleep -Milliseconds 150
    }
    throw 'Local service did not become ready. Check its runtime logs.'
}
function Wait-QydDebugger([string]$Source,[string]$Log) {
    for ($taskAttempt=0;$taskAttempt -lt 40;$taskAttempt++) {
        if ((Get-QydListener 62000) -and (Get-QydListener 9421)) {
            Assert-QydOwner 62000 $Source
            Assert-QydOwner 9421 $Source
            if ((Test-Path -LiteralPath $Log) -and (Select-String -LiteralPath $Log -SimpleMatch '[frida] script loaded' -Quiet)) { return }
        }
        Start-Sleep -Milliseconds 250
    }
    throw 'Debugger did not become ready. Open Windows WeChat and check windows/runtime/debugger-error.log.'
}
function Stop-QydProcess([string]$Source) {
    $taskProcesses=@(Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('node.exe','python.exe','pythonw.exe') -and $_.CommandLine -and $_.CommandLine.IndexOf($Source,[StringComparison]::OrdinalIgnoreCase) -ge 0 })
    foreach ($taskProcess in $taskProcesses) {
        $taskCurrent=Get-CimInstance Win32_Process -Filter "ProcessId=$($taskProcess.ProcessId)" -ErrorAction SilentlyContinue
        if ($taskCurrent -and $taskCurrent.CreationDate -eq $taskProcess.CreationDate -and $taskCurrent.CommandLine -eq $taskProcess.CommandLine) { Stop-Process -Id $taskProcess.ProcessId -ErrorAction SilentlyContinue }
    }
}
