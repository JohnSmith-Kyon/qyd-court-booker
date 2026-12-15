[CmdletBinding(SupportsShouldProcess=$true)]
param()
. (Join-Path $PSScriptRoot '..\scripts\Lifecycle.ps1')
$taskServer=Join-Path $PSScriptRoot 'app.py'
if ($PSCmdlet.ShouldProcess($PSScriptRoot,'Stop the QYD Android ADB service')) {
    Assert-QydOwner 18765 $taskServer
    try {
        $taskState=Invoke-RestMethod 'http://127.0.0.1:18765/api/state' -TimeoutSec 2
        if ($taskState.app -eq 'qyd-booker' -and $taskState.running) { Invoke-RestMethod 'http://127.0.0.1:18765/api/stop' -Method Post -Headers @{Origin='http://127.0.0.1:18765';'X-Session-Token'=$taskState.token} -ContentType 'application/json' -Body '{}' -TimeoutSec 3 | Out-Null }
    } catch { }
    Stop-QydProcess $taskServer
}
