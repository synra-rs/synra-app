# Windows PowerShell 7. Run from the repository root after building the frontend.
param(
    [ValidateRange(1, 100)][int] $Runs = 20,
    [ValidateRange(0, 840)][int] $IdleSeconds = 0,
    [string] $HotkeyPackage
)

$ErrorActionPreference = 'Stop'
if ($HotkeyPackage -and $IdleSeconds) { throw 'Run the idle and plugin probes separately' }
$profileName = if ($HotkeyPackage) { 'com.synra.ui-probe' } else { 'com.synra.startup-probe' }
$profilePath = Join-Path $env:APPDATA $profileName
$binary = Join-Path $PSScriptRoot '../src-tauri/target/release/synra-app.exe'

function Get-ProbeSample([int] $RootId) {
    $rows = Get-CimInstance Win32_PerfRawData_PerfProc_Process
    $family = [Collections.Generic.HashSet[int]]::new()
    [void] $family.Add($RootId)
    do {
        $before = $family.Count
        foreach ($row in $rows) {
            if ($family.Contains($row.CreatingProcessID)) {
                [void] $family.Add($row.IDProcess)
            }
        }
    } while ($family.Count -gt $before)
    $owned = @($rows | Where-Object { $family.Contains($_.IDProcess) })
    if (!$owned.Count) { throw 'The probe stopped before the idle interval ended' }
    $cpu = @{}
    foreach ($row in $owned) { $cpu[$row.IDProcess] = $row.PercentProcessorTime }
    [pscustomobject]@{
        Time = $owned[0].Timestamp_Sys100NS
        Cpu = $cpu
        PrivateMB = ($owned | Measure-Object WorkingSetPrivate -Sum).Sum / 1e6
    }
}

function Measure-ProbeIdle([int] $RootId) {
    Start-Sleep -Seconds 15
    $previous = Get-ProbeSample $RootId
    $first = $previous.Time
    $memory = @($previous.PrivateMB)
    $ticks = 0.0
    do {
        Start-Sleep -Seconds 5
        $current = Get-ProbeSample $RootId
        foreach ($key in $current.Cpu.Keys) {
            if ($previous.Cpu.ContainsKey($key)) {
                $ticks += $current.Cpu[$key] - $previous.Cpu[$key]
            }
        }
        $memory += $current.PrivateMB
        $previous = $current
    } while (($previous.Time - $first) / 1e7 -lt $IdleSeconds)
    $summary = $memory | Measure-Object -Average -Maximum
    [pscustomobject]@{
        DurationSeconds = ($previous.Time - $first) / 1e7
        CpuPercent = 100 * $ticks / ($previous.Time - $first) / [Environment]::ProcessorCount
        MeanPrivateMB = $summary.Average
        PeakPrivateMB = $summary.Maximum
        Samples = $memory.Count
    }
}

$config = $env:TAURI_CONFIG
$hold = $env:SYNRA_PROBE_HOLD_SECONDS
$previousPackage = $env:SYNRA_PROBE_HOTKEY
try {
    $env:SYNRA_PROBE_HOTKEY = $null
    if ($HotkeyPackage) {
        cargo run --locked --no-default-features --manifest-path src-tauri/Cargo.toml --example plugin_probe_fixture -- (Resolve-Path -LiteralPath $HotkeyPackage).Path
        if ($LASTEXITCODE) { throw 'UI fixture build failed' }
        $env:SYNRA_PROBE_HOTKEY = (Resolve-Path src-tauri/target/ui-probe).Path
    }
    $env:TAURI_CONFIG = @{
        identifier = $profileName
        plugins = @{ 'deep-link' = @{ desktop = @{ schemes = @() } } }
    } | ConvertTo-Json -Depth 5 -Compress
    cargo build --locked --release --manifest-path src-tauri/Cargo.toml --bin synra-app --features 'tauri/custom-protocol,official-plugin-tests' --target-dir src-tauri/target
    if ($LASTEXITCODE) { throw 'Probe build failed' }
    for ($i = 1; $i -le $Runs; $i++) {
        $idle = $i -eq $Runs -and $IdleSeconds -gt 0
        $env:SYNRA_PROBE_HOLD_SECONDS = if ($idle) { $IdleSeconds + 45 } else { 0 }
        $process = Start-Process -FilePath $binary -ArgumentList '--startup-probe' -PassThru -WindowStyle Hidden
        $started = $process.StartTime.ToUniversalTime()
        $file = Join-Path $profilePath "home-$($process.Id).json"
        if ($idle) {
            Start-Sleep -Seconds 2
            if ($process.HasExited) { throw 'The idle probe failed to start' }
            Measure-ProbeIdle $process.Id
        }
        if (!$process.WaitForExit(60000) -or $process.ExitCode -ne 0) {
            Get-Content -LiteralPath (Join-Path $profilePath 'crash.log') -Tail 3 | Write-Warning
            throw "Probe failed on run $i with exit code $($process.ExitCode)"
        }
        $sample = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
        $ready = [DateTime]::UnixEpoch.AddTicks($sample.readyUs * 10)
        if ($ready -lt $started) { throw 'Stale readiness sample' }
        if ($HotkeyPackage) {
            $file = Join-Path $profilePath "plugin-$($process.Id).json"
            $plugin = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
            [pscustomobject]@{
                Run = $i
                FirstMs = $plugin.firstUs / 1000
                ReopenedMs = $plugin.reopenedUs / 1000
            }
            continue
        }
        [pscustomobject]@{
            Run = $i
            ProcessMs = ($ready - $started).TotalMilliseconds
            BuilderMs = $sample.builderUs / 1000
            AfterReadyMs = if (!$idle) { ($process.ExitTime.ToUniversalTime() - $ready).TotalMilliseconds }
        }
    }
}
finally {
    $env:TAURI_CONFIG = $config
    $env:SYNRA_PROBE_HOTKEY = $previousPackage
    $env:SYNRA_PROBE_HOLD_SECONDS = $hold
}
