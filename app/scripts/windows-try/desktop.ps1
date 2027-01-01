param([string]$Do, [string]$A, [string]$B, [int]$X, [int]$Y, [int]$W, [int]$H)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class Win {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  public struct RECT { public int L, T, R, B; }
  public static List<string> All() {
    var found = new List<string>();
    EnumWindows((h, l) => { if (!IsWindowVisible(h)) return true;
      var s = new StringBuilder(300); GetWindowText(h, s, 300); if (s.Length == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid); RECT r; GetWindowRect(h, out r);
      bool top = (GetWindowLong(h, -20) & 8) != 0;
      found.Add(h.ToInt64() + "|" + pid + "|" + r.L + "," + r.T + " " + (r.R - r.L) + "x" + (r.B - r.T) + "|" + (top ? "on top" : "normal") + "|" + s);
      return true; }, IntPtr.Zero);
    return found;
  }
}
"@
[void][Win]::SetProcessDPIAware()
switch ($Do) {
  'shot' {
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    $g = [System.Drawing.Graphics]::FromImage($i)
    $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $i.Size)
    $i.Save($A, [System.Drawing.Imaging.ImageFormat]::Png)
    "$($b.Width)x$($b.Height), $([System.Windows.Forms.Screen]::AllScreens.Count) display(s)"
  }
  'windows' { [Win]::All() }
  'move' { [Win]::MoveWindow([IntPtr][int64]$A, $X, $Y, $W, $H, $true) }
  'front' { [Win]::SetForegroundWindow([IntPtr][int64]$A); Start-Sleep -Milliseconds 400; [Win]::GetForegroundWindow().ToInt64() }
  'close' { [Win]::PostMessage([IntPtr][int64]$A, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) }
  'key' { [Win]::keybd_event([byte]$X, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [Win]::keybd_event([byte]$X, 0, 2, [UIntPtr]::Zero); "pressed in front of $([Win]::GetForegroundWindow().ToInt64())" }
  'traces' {
    "## AppData"
    foreach ($d in $env:APPDATA, $env:LOCALAPPDATA) { Get-ChildItem $d -Force -ErrorAction SilentlyContinue | Where-Object Name -match 'church' | ForEach-Object { $_.FullName } }
    "## Run key"
    (Get-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue).Property
    "## HKCU Software"
    Get-ChildItem 'HKCU:\Software' | Where-Object Name -match 'church' | ForEach-Object Name
    Get-ChildItem 'HKCU:\Software\Classes' -ErrorAction SilentlyContinue | Where-Object Name -match 'church|opensong|chsongs|pptx' | ForEach-Object Name
    Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Where-Object Name -match 'church' | ForEach-Object Name
    "## Credentials"
    (cmdkey /list) | Select-String 'church|data-key' | ForEach-Object { $_.Line.Trim() }
    "## Firewall rules"
    Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue | Where-Object Program -match 'church' | ForEach-Object Program
    "## Scheduled tasks"
    Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object TaskName -match 'church' | ForEach-Object TaskName
    "## Processes and ports"
    Get-Process | Where-Object ProcessName -match 'church' | ForEach-Object {
      $p = $_; $ports = (Get-NetTCPConnection -State Listen -OwningProcess $p.Id -ErrorAction SilentlyContinue | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" }) -join ' '
      "$($p.ProcessName) $($p.Path) $ports" }
  }
}
