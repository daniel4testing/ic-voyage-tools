param($Exe)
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
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X, Y; }
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public static IntPtr At(int x, int y) { return GetAncestor(WindowFromPoint(new PT { X = x, Y = y }), 2); }
  public static void Click(int x, int y) { SetCursorPos(x, y); mouse_event(2, 0, 0, 0, IntPtr.Zero); mouse_event(4, 0, 0, 0, IntPtr.Zero); }
  public static string Where(IntPtr h) { R r; GetWindowRect(h, out r); return r.L + "," + r.T + "," + (r.Rt - r.L) + "," + (r.B - r.T); }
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

[void][W]::SetProcessDPIAware()
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
try { Set-DisplayResolution -Width 1920 -Height 1080 -Force } catch { "no resolution change: $_" | Out-Host }
Start-Sleep 2; "screen: $([System.Windows.Forms.Screen]::PrimaryScreen.Bounds)" | Out-Host
function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $m = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($m); $g.CopyFromScreen(0, 0, 0, 0, $m.Size)
  $j = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | ? MimeType -eq 'image/jpeg'
  $q = New-Object System.Drawing.Imaging.EncoderParameters 1; $q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 60L
  $m.Save("$here\$name.jpg", $j, $q); $t = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$here\$name.jpg"))
  for ($i = 0; $i -lt $t.Length; $i += 4000) { "SHOT $name " + $t.Substring($i, [Math]::Min(4000, $t.Length - $i)) | Out-Host }
}
$title = 'Puzzle Pirates - Tester on the Emerald ocean'
$gp = Start-Process pwsh -NoNewWindow -PassThru -ArgumentList '-NoProfile', '-File', "$here\game.ps1", "`"$title`"", "`"$here`""
for ($i = 0; $i -lt 100; $i++) { $G = [W]::Find($title); if ($G -ne 0) { break }; Start-Sleep -Milliseconds 200 }
$other = Win 'Some other program' 200 100 900 700 'Gray'; $O = $other.H
"game: $([W]::Where($G))" | Out-Host
$app = Start-Process $Exe -PassThru
for ($i = 0; $i -lt 200; $i++) { $S = [W]::Find('Barnacle for Business'); if ($S -ne 0) { break }; Start-Sleep -Milliseconds 200 }
$B = [W]::Find('Barnacle'); [void][W]::MoveWindow($B, 1540, 860, 360, 200, $true)
Start-Sleep 5
function Awake { [W]::SetCursorPos((Get-Random -Min 20 -Max 60), 700) | Out-Null }
Awake; [W]::Front($G)
$tipT = 'Barnacle - Barney'
function Tip { [W]::Find($tipT) }
Check 'pop-up shows over the game' { Awake; (Tip) -ne 0 } 60
Start-Sleep 2; $pop = Tip
"tip: $([W]::Where($pop)) top: $([W]::Top($pop))" | Out-Host; State; Shot 'scene'
Check 'the game keeps the keyboard' { [W]::GetForegroundWindow() -eq $G }
$was = [W]::Where((Tip))
Set-Content "$here\page.txt" 'stock'
Check 'inventory opened: the pop-up is there' { $n = Tip; $n -ne 0 -and [W]::Where($n) -ne $was } 15
Set-Content "$here\page.txt" 'scene'; Start-Sleep 4; $was = [W]::Where((Tip)); Set-Content "$here\page.txt" 'stock'
Check 'opened a second time: at once' { $n = Tip; $n -ne 0 -and [W]::Where($n) -ne $was } 5
Start-Sleep 2
$pop = Tip; "tip on the page: $([W]::Where($pop))" | Out-Host; Shot 'stock'
$r = New-Object W+R; [void][W]::GetWindowRect($pop, [ref]$r); $cx = [int](($r.L + $r.Rt) / 2); $cy = [int](($r.T + $r.B) / 2)
Check 'it is above the game' { (Order @($pop, $G)) }
Check 'what is under the mouse is the game, not the pop-up' { [W]::At($cx, $cy) -eq $G }
foreach ($x in ($r.L + 20), $cx, ($r.Rt - 90), ($r.Rt - 30)) { Remove-Item "$here\clicks.txt" -ErrorAction SilentlyContinue; [W]::Click($x, $cy); Check "a click at $x goes to the game" { Test-Path "$here\clicks.txt" } }
Check 'the game still in front' { [W]::GetForegroundWindow() -eq $G }
function GameCopy($text) { Remove-Item "$here\copied.txt" -ErrorAction SilentlyContinue; [IO.File]::WriteAllText("$here\copy.tmp", $text); Move-Item "$here\copy.tmp" "$here\copy.txt"; while (-not (Test-Path "$here\copied.txt")) { Start-Sleep -Milliseconds 10 } }
$S = [W]::Find('Barnacle for Business')
GameCopy '{"volumeCapacity":113000,"contents":[{"Iron":650},{"Wood":900}],"inventoryOid":1,"massCapacity":226000,"coffers":120500}'
Start-Sleep 3; Shot 'copied-inventory'
$was = [W]::Where((Tip)); Set-Content "$here\page.txt" 'records'
Check 'records opened: the pop-up is there' { $n = Tip; $n -ne 0 -and [W]::Where($n) -ne $was } 15
Start-Sleep 2; Shot 'records'
GameCopy "December 20, 2026, 12:05 PM`t48`tSold 1 unit of Large cannon balls to Testbuyer at Test Forge.`nDecember 20, 2026, 11:26 AM`t96`tSold 2 units of Large cannon balls to Testbuyer at Test Forge."
[W]::Front($S)
"in front right after the copy: $([W]::Title([W]::GetForegroundWindow()))" | Out-Host
Start-Sleep 4; Shot 'copied-records'
[W]::Front($G); Set-Content "$here\page.txt" 'stock'; Start-Sleep 4
$dx = [W]::Left((Tip)); [void][W]::MoveWindow($G, 60, 40, 1446, 979, $true)
Check 'moves with the game' { [W]::Left((Tip)) -eq $dx + 60 } 2
[W]::Front($O)
Check 'another program in front: gone' { (Tip) -eq 0 } 1
Holds 'and stays gone' { (Tip) -eq 0 } 4
[W]::Front($G)
Check 'back in the game: back' { (Tip) -ne 0 } 8
[void][W]::ShowWindow($G, 6)
Check 'game minimised: gone' { (Tip) -eq 0 } 1
[void][W]::ShowWindow($G, 9); [W]::Front($G)
Check 'game back: back' { (Tip) -ne 0 } 10
Shot 'back'
$S = [W]::Find('Barnacle for Business'); [void][W]::PostMessage($S, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
Check 'Barnacle for Business closed: gone' { (Tip) -eq 0 } 3
Check 'Barnacle itself still open' { -not $app.HasExited }
Stop-Process -Id $app.Id, $gp.Id, $other.P.Id -ErrorAction SilentlyContinue
"$script:bad failed"; exit $script:bad
