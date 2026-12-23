# How long Barnacle takes to follow the game when it's moved. Prints JSON (ms per move).
param($N = 20)
. "$PSScriptRoot\lib.ps1"
$G = [W]::Find('Puzzle Pirates*'); $B = [W]::Find('Barnacle')
$r = New-Object W+R; $times = @(); $x = 420
for ($i = 0; $i -lt $N; $i++) {
  Start-Sleep -Milliseconds (700 + (Get-Random 500))
  $x = if ($x -eq 420) { 480 } else { 420 }
  $gap = [W]::Left($G) - [W]::Left($B)
  [void][W]::MoveWindow($G, $x, 40, 560, 560, $true)
  $t = [Diagnostics.Stopwatch]::StartNew()
  while (([W]::Left($G) - [W]::Left($B)) -ne $gap -and $t.ElapsedMilliseconds -lt 8000) { Start-Sleep -Milliseconds 4 }
  $times += [int]$t.ElapsedMilliseconds
}
ConvertTo-Json -Compress $times
