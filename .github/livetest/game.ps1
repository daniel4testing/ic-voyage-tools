param($Title, $Here)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object System.Windows.Forms.Form
$f.Text = $Title; $f.StartPosition = 'Manual'; $f.Left = 0; $f.Top = 0
$f.ClientSize = New-Object System.Drawing.Size 1430, 940
$pics = @{}; foreach ($n in 'scene', 'stock', 'records') { $pics[$n] = [System.Drawing.Bitmap]::new("$Here\$n.png") }
$script:now = 'scene'
$f.Add_Paint({ param($s, $e) $e.Graphics.DrawImageUnscaled($pics[$script:now], 0, 0) })
$f.Add_MouseDown({ param($s, $e) Add-Content "$Here\clicks.txt" "$($e.X),$($e.Y)" })
$t = New-Object System.Windows.Forms.Timer; $t.Interval = 50
$t.Add_Tick({ if (Test-Path "$Here\page.txt") { $n = (Get-Content "$Here\page.txt" -Raw).Trim(); if ($n -and $n -ne $script:now) { $script:now = $n; $f.Invalidate() } }
  if (Test-Path "$Here\copy.txt") { $c = Get-Content "$Here\copy.txt" -Raw; Remove-Item "$Here\copy.txt"; [System.Windows.Forms.Clipboard]::SetText($c); Set-Content "$Here\copied.txt" 'yes' } })
$t.Start()
[System.Windows.Forms.Application]::Run($f)
