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
