# Clicks the history window's X
. "$PSScriptRoot\lib.ps1"
Add-Type '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l);' -Name P -Namespace X
$h = [W]::Find('Barnacle - History'); if ($h -ne 0) { [void][X.P]::PostMessage($h, 0x10, 0, 0) }
