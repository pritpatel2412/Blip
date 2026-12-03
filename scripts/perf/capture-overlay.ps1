# Launch packaged app, wait, PrintWindow-capture the overlay's own surface.
param(
  [string]$ExePath = "D:\Pet\node_modules\electron\dist\electron.exe",
  [string]$AppArgs = "D:\Pet\release\win-unpacked\resources\app.asar",
  [string]$Out = "D:\Pet\scripts\perf\run-artifacts\overlay-printwindow.png"
)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public struct RECT { public int Left, Top, Right, Bottom; }
public class PW {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
}
"@
Add-Type -AssemblyName System.Drawing

$p = Start-Process -FilePath $ExePath -ArgumentList $AppArgs -PassThru
Start-Sleep -Seconds 8

$script:foundHwnds = @()
$cb = [PW+EnumWindowsProc]{
  param($h, $l)
  $wpid = 0
  [PW]::GetWindowThreadProcessId($h, [ref]$wpid) | Out-Null
  if ($wpid -eq $p.Id -and [PW]::IsWindowVisible($h)) { $script:foundHwnds += $h }
  return $true
}
[PW]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null

$overlay = [IntPtr]::Zero
foreach ($h in $script:foundHwnds) {
  $rect = New-Object RECT
  [PW]::GetWindowRect($h, [ref]$rect) | Out-Null
  $w = [int]$rect.Right - [int]$rect.Left
  $hh = [int]$rect.Bottom - [int]$rect.Top
  Write-Output ("window: {0}x{1} at {2},{3}" -f $w, $hh, $rect.Left, $rect.Top)
  if ($w -le 300 -and $hh -le 320 -and $w -gt 100) { $overlay = $h }
}

if ($overlay -eq [IntPtr]::Zero) { Write-Output "OVERLAY NOT FOUND"; Stop-Process -Id $p.Id -Force; exit 1 }

$rect2 = New-Object RECT
[PW]::GetWindowRect($overlay, [ref]$rect2) | Out-Null
$w = [int]$rect2.Right - [int]$rect2.Left
$hh = [int]$rect2.Bottom - [int]$rect2.Top
$bmp = New-Object System.Drawing.Bitmap $w, $hh
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
[PW]::PrintWindow($overlay, $hdc, 2) | Out-Null   # 2 = PW_RENDERFULLCONTENT
$g.ReleaseHdc($hdc)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output ("saved: " + $Out + " (" + $w + "x" + $hh + ")")
$g.Dispose(); $bmp.Dispose()
Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
