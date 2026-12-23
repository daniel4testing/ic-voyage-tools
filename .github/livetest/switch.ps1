# Coming back to the history window from another program in the ways people do it: Alt+Tab, the taskbar's own call, and SetForegroundWindow.
. "$PSScriptRoot\lib.ps1"
Add-Type '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void SwitchToThisWindow(System.IntPtr h, bool alt);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, System.IntPtr e);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, System.IntPtr e);' -Name M -Namespace X
$O = [W]::Find('Some other program'); $H = [W]::Find('Barnacle - History'); $B = [W]::Find('Barnacle'); $G = [W]::Find('Puzzle Pirates*')
function Click($x, $y) { [void][X.M]::SetCursorPos($x, $y); [X.M]::mouse_event(2, 0, 0, 0, 0); [X.M]::mouse_event(4, 0, 0, 0, 0); Start-Sleep -Milliseconds 700 }
function Setup { [W]::Front($O); Start-Sleep -Milliseconds 700; Click 1500 110; Click 300 650; if (-not (Order @($O, $H))) { "   setup: other program isn't above history" | Out-Host; State } }
for ($i = 1; $i -le 3; $i++) {
  Setup
  [X.M]::keybd_event(0x12,0,0,0); [X.M]::keybd_event(9,0,0,0); Start-Sleep -Milliseconds 120; [X.M]::keybd_event(9,0,2,0); Start-Sleep -Milliseconds 120; [X.M]::keybd_event(0x12,0,2,0)
  Check "Alt+Tab back to history, time $i" { (Order @($H, $O)) -and [W]::GetForegroundWindow() -eq $H }
  Setup
  [X.M]::SwitchToThisWindow($H, $true)
  Check "taskbar-style switch to history, time $i" { (Order @($H, $O)) -and [W]::GetForegroundWindow() -eq $H }
}
Setup; [W]::Front($H); Start-Sleep 1
"note: SetForegroundWindow on history: raised $(Order @($H, $O))" | Out-Host
[W]::Front($O); Start-Sleep 1; [W]::Front($H); Start-Sleep -Milliseconds 300; [W]::Front($O); Start-Sleep 1; [W]::Front($H); Start-Sleep 1
"note: twice in a row without a click: raised $(Order @($H, $O))" | Out-Host
exit $script:bad
