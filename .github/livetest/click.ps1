# A real mouse click on the part of a window that sticks out from under another program. A plain window is the control:
# it shows whether [W]::Front by itself raises a window on this machine.
. "$PSScriptRoot\lib.ps1"
Add-Type '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, System.IntPtr e);' -Name M -Namespace X
$O = [W]::Find('Some other program'); $H = [W]::Find('Barnacle - History'); $B = [W]::Find('Barnacle'); $G = [W]::Find('Puzzle Pirates*')
[W]::Front($G); Start-Sleep 1
[W]::Front($O); Start-Sleep 1; [W]::Front($G); Start-Sleep -Milliseconds 300
"control, plain game window brought up with Front: above the other program: $(Order @($G, $O))" | Out-Host
[W]::Front($O); Start-Sleep 1
Check 'other program covers history' { Order @($O, $H) }
[void][X.M]::SetCursorPos(1500, 110); [X.M]::mouse_event(2, 0, 0, 0, 0); [X.M]::mouse_event(4, 0, 0, 0, 0)
Check 'real click on history: it comes in front of the other program' { (Order @($H, $O)) -and [W]::GetForegroundWindow() -eq $H }
Holds 'and Barnacle leaves it there' { (Order @($H, $O)) -and (Order @($H, $B)) } 3
State
exit $script:bad
