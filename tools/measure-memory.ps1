# Measure the editor plus its WebView2 child-process tree. Run with only one
# instance of the chosen editor, after loading the same workload and waiting.
param(
    [ValidateSet("Noty", "MDFlash")][string]$App = "Noty",
    [int]$WaitSeconds = 10
)
Start-Sleep -Seconds $WaitSeconds
$roots = @(Get-Process -Name $App -ErrorAction SilentlyContinue)
if ($roots.Count -ne 1) { throw "Open exactly one $App process before running this script." }
$all = @(Get-CimInstance Win32_Process)
$ids = [System.Collections.Generic.HashSet[int]]::new()
[void]$ids.Add([int]$roots[0].Id)
do {
    $before = $ids.Count
    foreach ($p in $all) { if ($ids.Contains([int]$p.ParentProcessId)) { [void]$ids.Add([int]$p.ProcessId) } }
} while ($ids.Count -gt $before)
$perf = @(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process)
$rows = foreach ($procId in $ids) {
    $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if (!$p) { continue }
    $counter = $perf | Where-Object { $_.IDProcess -eq $procId } | Select-Object -First 1
    [PSCustomObject]@{
        PID = $procId
        Name = $p.ProcessName
        PrivateWorkingSetMB = if ($counter -and $null -ne $counter.WorkingSetPrivate) { [math]::Round($counter.WorkingSetPrivate / 1MB, 2) } else { $null }
        WorkingSetMB = [math]::Round($p.WorkingSet64 / 1MB, 2)
        PrivateBytesMB = [math]::Round($p.PrivateMemorySize64 / 1MB, 2)
    }
}
$rows | Format-Table -AutoSize
if (@($rows | Where-Object { $null -eq $_.PrivateWorkingSetMB }).Count -eq 0) {
    "Process-tree private working set: {0:N2} MB" -f (($rows | Measure-Object PrivateWorkingSetMB -Sum).Sum)
} else { "Private working set counter unavailable for at least one process." }
"Process-tree private committed bytes: {0:N2} MB" -f (($rows | Measure-Object PrivateBytesMB -Sum).Sum)
"Working set totals double-count shared pages; use private working set for like-for-like RAM comparisons."
