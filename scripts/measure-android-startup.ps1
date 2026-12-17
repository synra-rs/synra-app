# Each sample force-stops Synra on the specified Android test device. No data is cleared.
param(
    [Parameter(Mandatory)][string] $Serial,
    [ValidateRange(1, 100)][int] $Runs = 20
)

$ErrorActionPreference = 'Stop'
$component = 'com.synra.app/.MainActivity'

function Invoke-SynraDevice {
    $output = & adb -s $Serial @args
    if ($LASTEXITCODE) { throw "ADB failed for $Serial" }
    $output
}

function Get-StartupMilliseconds([string[]] $Lines, [string] $EventName) {
    $expression = "$EventName " + [regex]::Escape($component) + '(?: for user \d+)?: \+(?:(\d+)s)?(?:(\d+)ms)?\s*$'
    foreach ($line in $Lines) {
        if ($line -match $expression -and ($Matches[1] -or $Matches[2])) {
            return 1000 * [int] $Matches[1] + [int] $Matches[2]
        }
    }
}

for ($i = 1; $i -le $Runs; $i++) {
    $since = (Invoke-SynraDevice shell date '+%s.%3N').Trim()
    if ($since -notmatch '^\d+\.\d{3}$') { throw 'Device clock unavailable' }
    $launch = Invoke-SynraDevice shell am start -W -S -n $component
    if (!($launch -match '^Status: ok')) { throw "Launch $i failed: $launch" }
    $deadline = [DateTime]::UtcNow.AddSeconds(15)
    do {
        Start-Sleep -Milliseconds 300
        $logs = Invoke-SynraDevice logcat -d -T $since -s ActivityTaskManager:I
        $first = Get-StartupMilliseconds $logs 'Displayed'
        $ready = Get-StartupMilliseconds $logs 'Fully drawn'
    } while (($null -eq $ready -or $null -eq $first) -and [DateTime]::UtcNow -lt $deadline)
    if ($null -eq $first -or $null -eq $ready) {
        throw "Missing Android launch event on run $i. First frame $first, dashboard $ready"
    }
    [pscustomobject]@{
        Run = $i
        FirstFrameMs = $first
        HomeReadyMs = $ready
    }
    Start-Sleep -Seconds 1
}
