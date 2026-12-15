[CmdletBinding()]
param([switch]$NoBrowser)
. (Join-Path $PSScriptRoot '..\scripts\Lifecycle.ps1')
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskDebugger=Join-Path $taskRoot '.tools\WMPFDebugger\src\index.ts'
$taskServer=Join-Path $PSScriptRoot 'server.mjs'
$taskRuntime=Join-Path $PSScriptRoot 'runtime'
$taskUrl='http://127.0.0.1:18766'
$taskNode=(Get-Command node.exe -ErrorAction Stop).Source
if (-not (Test-Path -LiteralPath $taskDebugger) -or -not (Test-Path -LiteralPath (Join-Path $taskRoot 'node_modules\frida\build\frida_binding.node'))) { throw 'Run Setup.cmd from the project root first.' }
Assert-QydOwner 18766 $taskServer
Assert-QydOwner 62000 $taskDebugger
Assert-QydOwner 9421 $taskDebugger
New-Item -ItemType Directory -Force -Path $taskRuntime | Out-Null
if (-not (Get-QydListener 62000)) {
    Start-Process -FilePath $taskNode -ArgumentList @('--import','tsx',('"'+$taskDebugger+'"'),'--auto-detect') -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $taskRuntime 'debugger.log') -RedirectStandardError (Join-Path $taskRuntime 'debugger-error.log')
    Wait-QydDebugger $taskDebugger (Join-Path $taskRuntime 'debugger.log')
}
if (-not (Get-QydListener 18766)) {
    Start-Process -FilePath $taskNode -ArgumentList @('"'+$taskServer+'"') -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $taskRuntime 'server.log') -RedirectStandardError (Join-Path $taskRuntime 'server-error.log')
}
Wait-QydService $taskUrl 'qyd-query'
if (-not $NoBrowser) { Start-Process $taskUrl }
