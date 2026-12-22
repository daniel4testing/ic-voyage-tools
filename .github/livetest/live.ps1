param($Exe, [switch]$LongOnly)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class W {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int t, bool r);
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  public static string Title(IntPtr h) { var s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }
  // Visible windows, front to back
  public static List<IntPtr> All() { var l = new List<IntPtr>(); EnumWindows((h, x) => { if (IsWindowVisible(h)) l.Add(h); return true; }, IntPtr.Zero); return l; }
  public static IntPtr Find(string t) { foreach (var h in All()) if (Title(h) == t || (t.EndsWith("*") && Title(h).StartsWith(t.TrimEnd('*')))) return h; return IntPtr.Zero; }
  public static bool Top(IntPtr h) { return (GetWindowLong(h, -20) & 8) != 0; }
  public static void Front(IntPtr h) { keybd_event(0x12,0,0,IntPtr.Zero); keybd_event(0x12,0,2,IntPtr.Zero); SetForegroundWindow(h); }
  public static int Left(IntPtr h) { R r; GetWindowRect(h, out r); return r.L; }
}
"@
$script:bad = 0
function Check($name, [scriptblock]$ok, $within = 3) {
  $t = [Diagnostics.Stopwatch]::StartNew()
  while ($t.Elapsed.TotalSeconds -lt $within) { if (& $ok) { "PASS {0} ({1:n1}s)" -f $name, $t.Elapsed.TotalSeconds | Out-Host; return }; Start-Sleep -Milliseconds 50 }
  $script:bad++; "FAIL $name" | Out-Host; State
}
function Holds($name, [scriptblock]$ok, $for = 2) {
  $t = [Diagnostics.Stopwatch]::StartNew()
  while ($t.Elapsed.TotalSeconds -lt $for) { if (-not (& $ok)) { $script:bad++; "FAIL $name" | Out-Host; State; return }; Start-Sleep -Milliseconds 50 }
  "PASS $name (held ${for}s)" | Out-Host
}
function State { "   front: $([W]::Title([W]::GetForegroundWindow())) | order: " + (([W]::All() | % { $t = [W]::Title($_); if ($t) { "$t" + $(if ([W]::Top($_)) { '^' }) + $(if ([W]::IsIconic($_)) { '_' }) } }) -join ' > ') | Out-Host }
function Order($hs) { $all = [W]::All(); $i = $hs | % { $all.IndexOf($_) }; for ($k = 1; $k -lt $i.Count; $k++) { if ($i[$k-1] -lt 0 -or $i[$k-1] -ge $i[$k]) { return $false } }; $true }
$here = $PSScriptRoot
function Win($title, $x, $y, $w, $h, $c) {
  $p = Start-Process pwsh -NoNewWindow -PassThru -ArgumentList '-NoProfile', '-File', "$here\win.ps1", "`"$title`"", $x, $y, $w, $h, $c
  for ($i = 0; $i -lt 100; $i++) { $hw = [W]::Find($title); if ($hw -ne 0) { return @{ P = $p; H = $hw } }; Start-Sleep -Milliseconds 200 }
  throw "no window $title"
}
$g = Win 'Puzzle Pirates - Tester on the Emerald ocean' 420 40 560 560 'SteelBlue'
$o = Win 'Some other program' 0 0 1020 700 'Gray'
[W]::Front($g.H); Start-Sleep 1
$b = Start-Process $Exe -PassThru
for ($i = 0; $i -lt 150; $i++) { $bn = [W]::Find('Barnacle'); if ($bn -ne 0) { break }; Start-Sleep -Milliseconds 200 }
$G = $g.H; $O = $o.H; $B = $bn
Start-Sleep 8; State
[W]::Front($G)
Check 'docked, no longer always on top' { -not [W]::Top($B) } 20
if (-not $LongOnly) {
Check 'above the game, game in front' { (Order @($B, $G)) -and [W]::GetForegroundWindow() -eq $G }
[W]::Front($O)
Check 'another program covers both' { Order @($O, $B, $G) }
Holds 'and stays over them' { Order @($O, $B, $G) }
[W]::Front($G)
Check 'game clicked: Barnacle comes with it, game keeps the keyboard' { (Order @($B, $G, $O)) -and [W]::GetForegroundWindow() -eq $G }
[W]::Front($B); Start-Sleep 1; [W]::Front($O)
Check 'after using Barnacle, the other program covers both' { Order @($O, $B, $G) }
[W]::Front($G); Start-Sleep 1
[void][W]::ShowWindow($G, 6)
Check 'game minimised: Barnacle too' { [W]::IsIconic($B) }
[void][W]::ShowWindow($G, 9); [W]::Front($G)
Check 'game back: Barnacle back above it' { -not [W]::IsIconic($B) -and (Order @($B, $G, $O)) }
Check 'game keeps the keyboard' { [W]::GetForegroundWindow() -eq $G }
[void][W]::ShowWindow($G, 6); Start-Sleep 1; [void][W]::ShowWindow($B, 9)
Holds 'opened by hand while the game is minimised: stays open' { -not [W]::IsIconic($B) } 3
[void][W]::ShowWindow($G, 9); Start-Sleep 1
[void][W]::ShowWindow($B, 6); Start-Sleep 1
[void][W]::ShowWindow($G, 6); Start-Sleep 1; [void][W]::ShowWindow($G, 9)
Holds 'minimised by hand: does not come back with the game' { [W]::IsIconic($B) } 3
[void][W]::ShowWindow($B, 9); [W]::Front($G); Start-Sleep 1
[void][W]::ShowWindow($G, 6); Check 'hidden again' { [W]::IsIconic($B) }
Start-Process $Exe
Check 'started again while hidden: opens' { -not [W]::IsIconic($B) } 15
[void][W]::ShowWindow($G, 9); [W]::Front($G); Start-Sleep 2
}
# Hidden for 7 minutes: browsers slow timers right down after 5
[W]::Front($O); Start-Sleep 420
$before = [W]::Left($B); [void][W]::MoveWindow($G, 460, 40, 540, 560, $true)
Check 'covered for 7 minutes, still follows the game at once' { [W]::Left($B) -ne $before } 70
[W]::Front($G); Start-Sleep 2; [void][W]::ShowWindow($G, 6)
Check 'minimised' { [W]::IsIconic($B) } 70
Start-Sleep 420
[void][W]::ShowWindow($G, 9)
Check 'minimised for 7 minutes, back with the game' { -not [W]::IsIconic($B) } 70
[void][W]::ShowWindow($G, 9); [W]::Front($G); Start-Sleep 2; State
Stop-Process -Id $g.P.Id
Start-Sleep 2
Holds 'game closed: Barnacle still open, not on top' { -not $b.HasExited -and -not [W]::Top($B) } 1
Stop-Process -Id $b.Id, $o.P.Id -ErrorAction SilentlyContinue
"$script:bad failed"; exit $script:bad
