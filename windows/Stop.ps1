[CmdletBinding(SupportsShouldProcess=$true)]
param()
. (Join-Path $PSScriptRoot '..\scripts\Lifecycle.ps1')
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskServer=Join-Path $PSScriptRoot 'server.mjs'
$taskDebugger=Join-Path $taskRoot '.tools\WMPFDebugger\src\index.ts'
if ($PSCmdlet.ShouldProcess($taskRoot,'Stop the QYD Windows service and debugger')) {
    Assert-QydOwner 18766 $taskServer
    try {
        $taskState=Invoke-RestMethod 'http://127.0.0.1:18766/api/state' -TimeoutSec 2
        if ($taskState.app -eq 'qyd-query' -and $taskState.run.active) {
            Invoke-RestMethod 'http://127.0.0.1:18766/api/stop' -Method Post -Headers @{Origin='http://127.0.0.1:18766';'X-Session-Token'=$taskState.token} -ContentType 'application/json' -Body '{}' -TimeoutSec 4 | Out-Null
        }
    } catch { }
    Stop-QydProcess $taskServer
    Stop-QydProcess $taskDebugger
    Write-Host 'QYD Windows service stopped. Reopen the mini-program after the next start.'
}
