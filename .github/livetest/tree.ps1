# Memory (private working set, MB) and CPU seconds of Barnacle and everything it started. Prints JSON.
param($RootId)
$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, KernelModeTime, UserModeTime
$ids = @([int]$RootId); do { $n = $ids.Count; $ids += $all | ? { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | % { [int]$_.ProcessId } } while ($ids.Count -gt $n)
$perf = @{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process | % { $perf[[int]$_.IDProcess] = $_.WorkingSetPrivate }
$mine = $all | ? { $ids -contains $_.ProcessId }
@{ mb = [math]::Round((($ids | % { $perf[$_] }) | Measure-Object -Sum).Sum / 1MB, 1)
   cpu = [math]::Round((($mine | % { $_.KernelModeTime + $_.UserModeTime }) | Measure-Object -Sum).Sum / 1e7, 3)
   processes = $mine.Count
   renderers = @($mine | ? { $_.CommandLine -match '--type=renderer' }).Count } | ConvertTo-Json -Compress
