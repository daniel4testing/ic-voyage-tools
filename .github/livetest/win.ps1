param($Title, $X, $Y, $W, $H, $Color)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object System.Windows.Forms.Form
$f.Text = $Title; $f.StartPosition = 'Manual'
$f.Left = $X; $f.Top = $Y; $f.Width = $W; $f.Height = $H; $f.BackColor = $Color
[System.Windows.Forms.Application]::Run($f)
