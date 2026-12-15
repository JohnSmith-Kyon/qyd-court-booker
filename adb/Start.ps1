[CmdletBinding()]
param([switch]$NoBrowser)
. (Join-Path $PSScriptRoot '..\scripts\Lifecycle.ps1')
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskPython=Join-Path $taskRoot '.venv\Scripts\python.exe'
$taskServer=Join-Path $PSScriptRoot 'app.py'
$taskRuntime=Join-Path $PSScriptRoot 'runtime'
Assert-QydOwner 18765 $taskServer
if (-not (Test-Path -LiteralPath $taskPython)) { throw 'Run Setup.cmd -WithAdb from the project root first.' }
New-Item -ItemType Directory -Force -Path $taskRuntime | Out-Null
if (-not (Get-QydListener 18765)) {
    Start-Process -FilePath $taskPython -ArgumentList @(('"'+$taskServer+'"'),'--no-browser') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $taskRuntime 'server.log') -RedirectStandardError (Join-Path $taskRuntime 'server-error.log')
}
Wait-QydService 'http://127.0.0.1:18765' 'qyd-booker'
if (-not $NoBrowser) { Start-Process 'http://127.0.0.1:18765' }
