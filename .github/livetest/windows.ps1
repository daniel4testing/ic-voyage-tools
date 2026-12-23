# How the history window behaves with the game, docking and minimising. Node clicks the button between stages.
param($Stage)
. "$PSScriptRoot\lib.ps1"
$G = [W]::Find('Puzzle Pirates*'); $O = [W]::Find('Some other program'); $B = [W]::Find('Barnacle'); $H = [W]::Find('Barnacle - History')
function Rect($h) { $r = New-Object W+R; [void][W]::GetWindowRect($h, [ref]$r); $r }
switch ($Stage) {
  'open' {
    Check 'history window is open and in front' { $script:H = [W]::Find('Barnacle - History'); $H -ne 0 -and [W]::GetForegroundWindow() -eq $H } 10
    $h1 = Rect $H; $b1 = Rect $B; "   history $($h1.L),$($h1.T) to $($h1.Rt),$($h1.B) | Barnacle $($b1.L),$($b1.T) to $($b1.Rt),$($b1.B)" | Out-Host
    Check 'it does not cover Barnacle (there is room beside it)' { $h1.L -ge ($b1.Rt - 16) -or $h1.Rt -le ($b1.L + 16) }
    Check 'it is a normal window, not always on top' { -not [W]::Top($H) }
    Holds 'Barnacle does not jump in front of it' { [W]::GetForegroundWindow() -eq $H -and (Order @($H, $B)) } 3
    [W]::Front($G)
    Check 'game clicked: game in front of history, Barnacle still beside the game' { (Order @($B, $G, $H)) -and [W]::GetForegroundWindow() -eq $G }
    Holds 'and it stays that way' { (Order @($B, $G, $H)) -and [W]::GetForegroundWindow() -eq $G } 3
    [W]::Front($H); Start-Sleep 1; [W]::Front($O)
    Check 'another program covers all three' { (Order @($O, $B, $G)) -and (Order @($O, $H)) }
    [W]::Front($H)
    Check 'history clicked: it comes to the front' { (Order @($H, $O)) -and [W]::GetForegroundWindow() -eq $H }
    Holds 'and Barnacle leaves it there' { [W]::GetForegroundWindow() -eq $H -and (Order @($H, $B)) } 3
    [W]::Front($G); Start-Sleep 1
    [void][W]::ShowWindow($G, 6)
    Check 'game minimised: Barnacle goes with it' { [W]::IsIconic($B) }
    Holds 'history stays open' { -not [W]::IsIconic($H) } 2
    [void][W]::ShowWindow($G, 9); [W]::Front($G)
    Check 'game back: Barnacle back beside it' { -not [W]::IsIconic($B) -and (Order @($B, $G)) }
    Check 'game keeps the keyboard' { [W]::GetForegroundWindow() -eq $G }
    [void][W]::ShowWindow($H, 6)
    Holds 'history minimised: Barnacle stays' { [W]::IsIconic($H) -and -not [W]::IsIconic($B) } 2
  }
  'again' {
    Check 'the button brings the minimised history back' { -not [W]::IsIconic($H) -and [W]::GetForegroundWindow() -eq $H }
    Check 'and there is only one' { @([W]::All() | ? { [W]::Title($_) -eq 'Barnacle - History' }).Count -eq 1 }
  }
  'undocked' {
    Check 'docking off: Barnacle is always on top again, history is not' { [W]::Top($B) -and -not [W]::Top($H) }
  }
  'closed' {
    Check 'history closed: Barnacle is still there' { [W]::Find('Barnacle - History') -eq 0 -and [W]::Find('Barnacle') -ne 0 }
  }
}
exit $script:bad
