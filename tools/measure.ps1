# Đo RAM và CPU thật của app cùng mọi tiến trình WebView2 của nó.
param([int]$Seconds = 15, [string]$Name = "Claude Office")
$root = Get-Process $Name -ErrorAction Stop | Select-Object -First 1
$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine
$ids = @($root.Id); do { $n = $ids.Count; $ids += $all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } | ForEach-Object ProcessId } while ($ids.Count -gt $n)
$cpu = { ($ids | ForEach-Object { (Get-Process -Id $_ -ErrorAction SilentlyContinue).TotalProcessorTime.TotalSeconds } | Measure-Object -Sum).Sum }
$each = @{}; $ids | % { $each["$_"] = (Get-Process -Id $_ -ea 0).TotalProcessorTime.TotalSeconds }; $a = & $cpu; $start = Get-Date; $g = 0; $k = [Math]::Max(1, [int]($Seconds / 2)); 1..$k | % { Start-Sleep 1; $g += (Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -match 'pid_(\d+)_' -and [int]$Matches[1] -in $ids -and $_.Name -match 'engtype_3D' } | Measure-Object UtilizationPercentage -Sum).Sum / $k }; $end = Get-Date; $b = & $cpu; $Seconds = ($end - $start).TotalSeconds; $ids | % { $each["$_"] = ((Get-Process -Id $_ -ea 0).TotalProcessorTime.TotalSeconds - $each["$_"]) / $Seconds * 100 }
$perf = Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.IDProcess -in $ids }
foreach ($p in $perf) { $k = ($all | Where-Object ProcessId -eq $p.IDProcess).CommandLine; $t = if ($k -match '--type=([\w-]+)') { $Matches[1] } else { 'chinh' }; "{0,-16} rieng {1,5:N0} MB  tong {2,5:N0} MB  CPU {3,5:N1}%" -f $t, ($p.WorkingSetPrivate / 1MB), ($p.WorkingSet / 1MB), $each["$($p.IDProcess)"] }
"TONG RAM rieng: {0:N0} MB, tien trinh: {1}" -f (($perf | Measure-Object WorkingSetPrivate -Sum).Sum / 1MB), $ids.Count
"CPU: {0:N1}% cua mot nhan, {1:N2}% ca may" -f (($b - $a) / $Seconds * 100), (($b - $a) / $Seconds * 100 / $env:NUMBER_OF_PROCESSORS)
"GPU 3D: {0:N1}%" -f $g
