# Chụp đúng cửa sổ app, kể cả khi bị cửa sổ khác che: tools/window.ps1 <ảnh.png> [tên tiến trình]
param([string]$Out,[string]$Name="Claude Office",[int]$Id=0)
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Win { public struct R { public int L, T, Rr, B; }
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }
'@
[void][Win]::SetProcessDPIAware()
$h = ($(if ($Id) { Get-Process -Id $Id } else { Get-Process $Name }) | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1).MainWindowHandle
$r = New-Object Win+R; [void][Win]::GetWindowRect($h, [ref]$r)
$b = New-Object Drawing.Bitmap ($r.Rr - $r.L), ($r.B - $r.T)
$g = [Drawing.Graphics]::FromImage($b); $dc = $g.GetHdc(); [void][Win]::PrintWindow($h, $dc, 2); $g.ReleaseHdc($dc)
$b.Save($Out); "$($b.Width)x$($b.Height)"


