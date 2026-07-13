# Emits the foreground window's process name (once) whenever it changes.
# Read line-by-line from the Electron main process.
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class FGWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@

$last = ""
while ($true) {
  $h = [FGWin]::GetForegroundWindow()
  [uint32]$procId = 0
  [void][FGWin]::GetWindowThreadProcessId($h, [ref]$procId)
  $name = ""
  try { $name = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { }
  if ($name -ne $last) {
    $last = $name
    [Console]::Out.WriteLine($name)
    [Console]::Out.Flush()
  }
  Start-Sleep -Milliseconds 1200
}
