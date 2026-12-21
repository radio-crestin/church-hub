# TEMPORARY (CH-346): every minute, the processes that used the most CPU since the last sample.
param([string]$Out)
$prev = @{}
while ($true) {
  $all = Get-Process | Where-Object { $null -ne $_.CPU }
  $rows = foreach ($p in $all) {
    $d = $p.CPU
    if ($prev.ContainsKey($p.Id)) { $d = $p.CPU - $prev[$p.Id] }
    [pscustomobject]@{ Name = $p.ProcessName; Id = $p.Id; D = [math]::Round($d, 1); WS = [math]::Round($p.WorkingSet64 / 1MB) }
  }
  $prev = @{}
  foreach ($p in $all) { $prev[$p.Id] = $p.CPU }
  $lines = @("== $(Get-Date -Format HH:mm:ss) processes=$($all.Count)")
  foreach ($r in ($rows | Sort-Object D -Descending | Select-Object -First 8)) {
    $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($r.Id)" -ErrorAction SilentlyContinue).CommandLine
    if ($cmd -and $cmd.Length -gt 160) { $cmd = $cmd.Substring(0, 160) }
    $lines += "  $($r.Name)#$($r.Id) cpu+$($r.D)s ws=$($r.WS)MB $cmd"
  }
  $lines += '  counts: ' + ((Get-Process | Group-Object ProcessName | Sort-Object Count -Descending | Select-Object -First 10 | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ' ')
  Add-Content -Path $Out -Value $lines
  Start-Sleep 60
}
