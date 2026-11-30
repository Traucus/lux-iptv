# Windows part of the local CI. Started by scripts/ci-windows.sh with a source.tar
# inside a new run folder. Keep this file ASCII: Windows PowerShell 5.1 reads it.
# It never installs the app.
param(
  [Parameter(Mandatory = $true)][string]$RunDir,
  [Parameter(Mandatory = $true)][string]$Label
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$source = Join-Path $RunDir 'src'
$archive = Join-Path $RunDir 'source.tar'
$reportPath = Join-Path $RunDir 'smoke.json'
$smokeTimeoutMs = 300000

function Invoke-Step([string]$Name, [scriptblock]$Command) {
  Write-Host ''
  Write-Host "== $Name =="
  # Native tools write progress to stderr; only their exit code decides.
  $ErrorActionPreference = 'Continue'
  $global:LASTEXITCODE = 0
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "step failed: $Name (exit $LASTEXITCODE)"
  }
}

function Assert-File([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "missing packaged file: $Path"
  }
  Write-Host "ok  $Path"
}

try {
  New-Item -ItemType Directory -Path $source | Out-Null
  Invoke-Step 'extract source' { & "$env:SystemRoot\System32\tar.exe" -xf $archive -C $source }
  Set-Location -LiteralPath $source

  # The packaged app must find libmpv on its own.
  Remove-Item Env:LUX_LIBMPV_DIR -ErrorAction SilentlyContinue
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

  Write-Host "label:   $Label"
  Write-Host "date:    $(Get-Date -Format o)"
  Write-Host "windows: $([Environment]::OSVersion.Version)"
  Invoke-Step 'node version' { node -v }
  $nodeVersion = [version](node -p 'process.versions.node')
  if ($nodeVersion.Major -ne 24 -or $nodeVersion -lt [version]'24.15.0') {
    throw "CI needs Node 24 (>= 24.15.0), found $nodeVersion"
  }
  Invoke-Step 'npm version' { npm.cmd -v }
  Invoke-Step 'npm ci' { npm.cmd ci --no-audit --no-fund }
  Invoke-Step 'typecheck' { npm.cmd run typecheck }
  Invoke-Step 'lint' { npm.cmd run lint }
  Invoke-Step 'tests with coverage' { npm.cmd run test:coverage }
  Invoke-Step 'electron binary' { node node_modules/electron/install.js }
  # The same command a person runs: pinned libmpv, addon with MSVC, build, NSIS.
  Invoke-Step 'libmpv, addon, build and NSIS installer' { npm.cmd run package:win }

  Write-Host ''
  Write-Host '== packaged files =='
  $unpacked = Join-Path $source 'release\win-unpacked'
  $executable = Join-Path $unpacked 'Lux IPTV.exe'
  $resources = Join-Path $unpacked 'resources'
  Assert-File $executable
  Assert-File (Join-Path $resources 'app.asar')
  Assert-File (Join-Path $resources 'libmpv\libmpv-2.dll')
  Assert-File (Join-Path $resources 'libmpv\lux-libmpv.node')
  $installers = @(Get-ChildItem -LiteralPath (Join-Path $source 'release') -Filter '*Setup*.exe' -File)
  if ($installers.Count -ne 1) {
    throw "expected one installer, found $($installers.Count)"
  }
  Assert-File $installers[0].FullName

  Write-Host ''
  Write-Host '== smoke test of the unpacked app =='
  $process = Start-Process -FilePath $executable -PassThru `
    -ArgumentList @('--smoke-test', "--smoke-report=`"$reportPath`"")
  $null = $process.Handle
  if (-not $process.WaitForExit($smokeTimeoutMs)) {
    Stop-Process -Id $process.Id -Force
    throw 'the smoke test did not finish in time'
  }
  if (-not (Test-Path -LiteralPath $reportPath)) {
    throw "the smoke test wrote no report (exit $($process.ExitCode))"
  }
  $reportText = Get-Content -LiteralPath $reportPath -Raw -Encoding UTF8
  Write-Host $reportText
  $report = $reportText | ConvertFrom-Json
  if ($process.ExitCode -ne 0 -or -not $report.ok) {
    throw "smoke test failed (exit $($process.ExitCode))"
  }
  if (-not $report.info.packaged) {
    throw 'the smoke test did not run the packaged app'
  }
  if ($report.info.libmpvDir -ne (Join-Path $resources 'libmpv')) {
    throw "libmpv folder is not the packaged one: $($report.info.libmpvDir)"
  }
  if (-not $report.info.userData) {
    throw 'the smoke test did not report its data folder'
  }
  $smokeData = [IO.Path]::GetFullPath([string]$report.info.userData)
  $temp = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
  if (-not $smokeData.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -or
      (Split-Path -Leaf $smokeData) -notlike 'lux-smoke-*') {
    throw "the smoke test did not use a temporary data folder: $smokeData"
  }

  $artifacts = Join-Path (Split-Path -Parent $RunDir) "artifacts\$Label"
  New-Item -ItemType Directory -Path $artifacts -Force | Out-Null
  Copy-Item -LiteralPath $installers[0].FullName -Destination $artifacts -Force
  $kept = Join-Path $artifacts $installers[0].Name
  Write-Host ''
  Write-Host "installer: $kept"
  Write-Host "sha256:    $((Get-FileHash -LiteralPath $kept -Algorithm SHA256).Hash)"
}
catch {
  Write-Host ''
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}

# Only a green run removes what it created: the work copy, the source archive and
# the temporary data folder of its own smoke test.
Set-Location -LiteralPath $RunDir
foreach ($created in @($source, $archive, $smokeData)) {
  try { Remove-Item -LiteralPath $created -Recurse -Force }
  catch { Write-Host "note: could not remove ${created}: $($_.Exception.Message)" }
}
exit 0
