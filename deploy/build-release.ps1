<#
.SYNOPSIS
    Builds the Windows production release package for Rubber MES.

.DESCRIPTION
    Compiles the API, the PLC service and the Next.js frontend, then stages a
    self-contained folder that can be copied to a customer PC and installed with
    install.ps1. No source folders, source maps or development env files are
    included.

    Run from a developer machine with Node.js and npm available.

.PARAMETER Version
    Release label. Defaults to the current date and time.

.PARAMETER OutputRoot
    Folder that receives release\RubberMES-<version>. Defaults to .\release.

.PARAMETER SkipWeb
    Reuse the existing web\.next build instead of rebuilding the frontend.

.PARAMETER SkipInstallers
    Do not download WinSW and the PostgreSQL binaries (only the application
    files are staged).

.PARAMETER PostgresZip
    Optional path to postgresql-<version>-windows-x64-binaries.zip. When given,
    the archive is used instead of downloading.
#>
[CmdletBinding()]
param(
    [string]$Version = (Get-Date -Format 'yyyy.MM.dd-HHmm'),
    [string]$OutputRoot = (Join-Path $PSScriptRoot '..\release'),
    [switch]$SkipWeb,
    [switch]$SkipInstallers,
    [string]$PostgresZip = ''
)

$ErrorActionPreference = 'Stop'

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
$stage = Join-Path $OutputRoot "RubberMES-$Version"
$app = Join-Path $stage 'app'

$winswUrl = 'https://github.com/winsw/winsw/releases/download/v2.12.0/WinSW-x64.exe'
$postgresUrl = 'https://get.enterprisedb.com/postgresql/postgresql-16.9-1-windows-x64-binaries.zip'

function Write-Step([string]$Message) {
    Write-Host ''
    Write-Host "== $Message" -ForegroundColor Cyan
}

function Invoke-Tool([string]$File, [string[]]$Arguments) {
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$File exited with code $LASTEXITCODE"
    }
}

function Copy-Tree([string]$Source, [string]$Destination, [string[]]$ExcludeDirs = @(), [string[]]$ExcludeFiles = @()) {
    if (-not (Test-Path $Source)) {
        throw "Missing source folder: $Source"
    }

    New-Item -ItemType Directory -Force -Path $Destination | Out-Null

    $arguments = @($Source, $Destination, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/MT:16', '/R:1', '/W:1')

    if ($ExcludeDirs.Count -gt 0) {
        $arguments += '/XD'
        $arguments += $ExcludeDirs
    }

    if ($ExcludeFiles.Count -gt 0) {
        $arguments += '/XF'
        $arguments += $ExcludeFiles
    }

    & robocopy @arguments | Out-Null

    if ($LASTEXITCODE -ge 8) {
        throw "robocopy failed with code $LASTEXITCODE ($Source -> $Destination)"
    }
}

function Copy-File([string]$Source, [string]$Destination) {
    $directory = Split-Path -Parent $Destination

    New-Item -ItemType Directory -Force -Path $directory | Out-Null
    Copy-Item -Path $Source -Destination $Destination -Force
}

function Get-RemoteFile([string]$Url, [string]$Destination) {
    if (Test-Path $Destination) {
        Write-Host "  using cached $(Split-Path -Leaf $Destination)"
        return
    }

    Write-Host "  downloading $Url"
    Invoke-WebRequest -Uri $Url -OutFile $Destination -UseBasicParsing
}

if (Test-Path $stage) {
    Write-Host "Removing previous staging folder $stage"
    Remove-Item -Path $stage -Recurse -Force
}

New-Item -ItemType Directory -Force -Path $app | Out-Null

Write-Step "Building the API"
Push-Location $repo
try {
    Invoke-Tool 'npx' @('prisma', 'generate', '--schema', 'api/prisma/schema.prisma')
} catch {
    Write-Warning "prisma generate failed: $($_.Exception.Message)"
    Write-Warning 'A running API can hold the Prisma engine; the existing generated client will be used.'
} finally {
    Pop-Location
}

Push-Location (Join-Path $repo 'api')
try {
    Invoke-Tool (Join-Path $repo 'node_modules\.bin\tsc.cmd') @('-p', 'tsconfig.build.json')
} finally {
    Pop-Location
}

Write-Step "Building the PLC service"
Push-Location $repo
try {
    Invoke-Tool 'npx' @('nx', 'build', '@rubber-mes/plc-service', '--configuration=production')
} finally {
    Pop-Location
}

if (-not $SkipWeb) {
    Write-Step 'Building the frontend (production, development env file excluded)'

    $envLocal = Join-Path $repo 'web\.env.local'
    $envLocalBackup = "$envLocal.release-bak"
    $movedEnv = $false

    if (Test-Path $envLocal) {
        Move-Item -Path $envLocal -Destination $envLocalBackup -Force
        $movedEnv = $true
    }

    # Bake the proxy target for the default production port layout.
    $env:API_INTERNAL_URL = 'http://127.0.0.1:3001'

    try {
        Push-Location $repo
        try {
            if (Test-Path (Join-Path $repo 'web\.next')) {
                Remove-Item (Join-Path $repo 'web\.next') -Recurse -Force
            }

            Invoke-Tool 'npm.cmd' @('run', 'build', '--workspace=web')
        } finally {
            Pop-Location
        }
    } finally {
        if ($movedEnv) {
            Move-Item -Path $envLocalBackup -Destination $envLocal -Force
        }
    }
}

Write-Step 'Staging application files'

Copy-Tree (Join-Path $repo 'node_modules') (Join-Path $app 'node_modules') `
    -ExcludeDirs @((Join-Path $repo 'node_modules\.cache')) `
    -ExcludeFiles @('*.map')

Get-ChildItem -Path (Join-Path $app 'node_modules\.prisma\client') -Filter '*.tmp*' -ErrorAction SilentlyContinue |
    Remove-Item -Force -ErrorAction SilentlyContinue

Copy-Tree (Join-Path $repo 'api\dist') (Join-Path $app 'api\dist') -ExcludeFiles @('*.map')
Copy-Tree (Join-Path $repo 'api\prisma') (Join-Path $app 'api\prisma') -ExcludeFiles @('*.ts', '*.tsbuildinfo', 'dev.db')
Copy-File (Join-Path $repo 'api\package.json') (Join-Path $app 'api\package.json')

Copy-Tree (Join-Path $repo 'web\.next') (Join-Path $app 'web\.next') `
    -ExcludeDirs @((Join-Path $repo 'web\.next\cache')) `
    -ExcludeFiles @('*.map')
Copy-Tree (Join-Path $repo 'web\public') (Join-Path $app 'web\public')
Copy-File (Join-Path $repo 'web\package.json') (Join-Path $app 'web\package.json')
Copy-File (Join-Path $repo 'web\next.config.js') (Join-Path $app 'web\next.config.js')
Copy-File (Join-Path $repo 'web\.next\BUILD_ID') (Join-Path $app 'web\.next\BUILD_ID')

Copy-Tree (Join-Path $repo 'plc-service\dist') (Join-Path $app 'plc-service\dist') -ExcludeFiles @('*.map', '*.tsbuildinfo')
Copy-File (Join-Path $repo 'plc-service\package.json') (Join-Path $app 'plc-service\package.json')

Copy-File (Join-Path $repo 'deploy\app\service-host.js') (Join-Path $app 'service-host.js')
Copy-File (Join-Path $repo 'package.json') (Join-Path $app 'package.json')

Write-Step 'Bundling the Node.js runtime'
$runtimeDir = Join-Path $stage 'runtime'
New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
Copy-File (Get-Command node).Source (Join-Path $runtimeDir 'node.exe')

if (-not $SkipInstallers) {
    Write-Step 'Downloading WinSW service wrappers'
    $svcDir = Join-Path $stage 'svc'
    New-Item -ItemType Directory -Force -Path $svcDir | Out-Null

    Get-RemoteFile $winswUrl (Join-Path $svcDir 'WinSW-x64.exe')

    Get-ChildItem -Path (Join-Path $PSScriptRoot 'winsw') -Filter '*.xml' | ForEach-Object {
        Copy-File $_.FullName (Join-Path $svcDir $_.Name)
    }

    Write-Step 'Preparing PostgreSQL binaries'
    $pgDir = Join-Path $stage 'pgsql'
    New-Item -ItemType Directory -Force -Path $pgDir | Out-Null

    $zipPath = $PostgresZip

    if (-not $zipPath) {
        $zipPath = Join-Path $env:TEMP 'rubber-mes-postgresql-binaries.zip'
        Get-RemoteFile $postgresUrl $zipPath
    }

    if (-not (Test-Path $zipPath)) {
        throw "PostgreSQL archive not found: $zipPath"
    }

    Expand-Archive -Path $zipPath -DestinationPath $pgDir -Force

    if (-not (Test-Path (Join-Path $pgDir 'bin\postgres.exe'))) {
        throw "PostgreSQL archive did not contain bin\postgres.exe: $zipPath"
    }
}

Write-Step 'Adding installation scripts'
foreach ($file in @('install.ps1', 'uninstall.ps1', 'backup.ps1')) {
    Copy-File (Join-Path $PSScriptRoot $file) (Join-Path $stage $file)
}

Copy-File (Join-Path $PSScriptRoot 'app.env.template') (Join-Path $stage 'app.env.template')
Copy-File (Join-Path $PSScriptRoot 'README-WINDOWS.md') (Join-Path $stage 'README-WINDOWS.md')

$gitCommit = ''
try {
    $gitCommit = (& git -C $repo rev-parse --short HEAD) 2>$null
} catch {
    $gitCommit = ''
}

@(
    "Rubber MES release $Version"
    "Built: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    "Git commit: $gitCommit"
    "Node runtime: $(node --version)"
    ''
    'Install with:  powershell -ExecutionPolicy Bypass -File install.ps1'
) | Set-Content -Path (Join-Path $stage 'VERSION.txt') -Encoding ASCII

Write-Step 'Release ready'
Write-Host "  $stage"
Write-Host '  Next: copy this folder to the customer PC and run install.ps1 as Administrator.'
