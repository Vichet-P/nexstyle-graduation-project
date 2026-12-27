#Requires -Version 7.0

[CmdletBinding()]
param(
    [ValidateSet('dev', 'start')]
    [string]$Mode = 'dev'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$serverExitCode = 1
$backendDirectory = Split-Path -Parent $PSScriptRoot

Push-Location -LiteralPath $backendDirectory

try {
    # Include bound server sockets: a backend with a stale socket can still
    # hold Prisma's engine DLL even when Windows no longer labels it Listen.
    # RemotePort 0 excludes ordinary established connections using this port.
    $backendProcessIds = @(
        Get-NetTCPConnection -ErrorAction Stop |
            Where-Object {
                $_.LocalPort -eq 5000 -and $_.RemotePort -eq 0
            } |
            Select-Object -ExpandProperty OwningProcess -Unique
    )

    foreach ($backendProcessId in $backendProcessIds) {
        Write-Host "Stopping process $backendProcessId on port 5000..."
        $backendProcess = Get-Process -Id $backendProcessId -ErrorAction Stop
        Stop-Process -InputObject $backendProcess -Force -ErrorAction Stop
        Wait-Process -InputObject $backendProcess -Timeout 15 -ErrorAction Stop
    }

    Write-Host 'Regenerating Prisma Client...'
    & npm.cmd run prisma:generate

    if ($LASTEXITCODE -ne 0) {
        throw "Prisma generation failed with exit code $LASTEXITCODE. The backend was not restarted."
    }

    Write-Host "Starting the backend with npm run $Mode..."
    & npm.cmd run $Mode
    $serverExitCode = $LASTEXITCODE
}
catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
}
finally {
    Pop-Location
}

exit $serverExitCode
