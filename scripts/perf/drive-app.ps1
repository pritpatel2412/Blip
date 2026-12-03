# Launch the packaged Blip app, measure startup + steady-state CPU/RAM,
# screenshot the pet overlay, drive a double-click hop and the pause hotkey,
# then report. Usage: powershell -NoProfile -ExecutionPolicy Bypass -File drive-app.ps1
param(
  [string]$ExePath = "D:\Pet\node_modules\electron\dist\electron.exe",
  [string]$AppArgs = "D:\Pet\release\win-unpacked\resources\app.asar",
  [int]$SampleSeconds = 45,
  [string]$OutDir = "D:\Pet\scripts\perf\run-artifacts"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$report = [System.Collections.Generic.List[string]]::new()

function Log($msg) {
  $line = "[{0}] {1}" -f (Get-Date -Format "HH:mm:ss.fff"), $msg
  Write-Host $line
  $report.Add($line)
}

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class Win32 {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

# ---- launch ----
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath $ExePath -ArgumentList $AppArgs -PassThru
Log ("launched pid {0} ({1} {2})" -f $p.Id, $ExePath, $AppArgs)

# ---- wait for overlay window (small visible window, 220x230) ----
$overlayHwnd = [IntPtr]::Zero
$deadline = (Get-Date).AddSeconds(45)
while ((Get-Date) -lt $deadline -and $overlayHwnd -eq [IntPtr]::Zero) {
  Start-Sleep -Milliseconds 400
  $script:foundHwnds = @()
  $cb = [Win32+EnumWindowsProc]{
    param($h, $l)
    $wpid = 0
    [Win32]::GetWindowThreadProcessId($h, [ref]$wpid) | Out-Null
    if ($wpid -eq $p.Id -and [Win32]::IsWindowVisible($h)) {
      $script:foundHwnds += $h
    }
    return $true
  }
  [Win32]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
  foreach ($h in $script:foundHwnds) {
    $rect = New-Object Win32+RECT
    [Win32]::GetWindowRect($h, [ref]$rect) | Out-Null
    $w = [int]$rect.Right - [int]$rect.Left
    $hh = [int]$rect.Bottom - [int]$rect.Top
    if ($w -le 300 -and $hh -le 320 -and $w -gt 100) { $overlayHwnd = $h }
  }
}
if ($overlayHwnd -eq [IntPtr]::Zero) { Log "OVERLAY NOT FOUND"; $report | Out-File "$OutDir\report.txt"; exit 1 }
$sw.Stop()
Log ("overlay window found after {0:N1}s" -f $sw.Elapsed.TotalSeconds)

# ---- steady-state sampling ----
$samples = @()
for ($i = 0; $i -lt $SampleSeconds / 5; $i++) {
  Start-Sleep -Seconds 5
  $proc = Get-Process -Id $p.Id -ErrorAction SilentlyContinue
  if (-not $proc) { Log "PROCESS EXITED"; break }
  $cpu = $proc.TotalProcessorTime.TotalSeconds
  $ram = [math]::Round($proc.WorkingSet64 / 1MB, 1)
  $samples += ,@($cpu, $ram)
}
$proc = Get-Process -Id $p.Id -ErrorAction SilentlyContinue
if ($proc) {
  $cpu0 = $samples[0][0]; $cpuN = $samples[-1][0]
  $elapsedCpu = $cpuN - $cpu0
  $wallSec = ($samples.Count - 1) * 5
  $cpuPct = [math]::Round(($elapsedCpu / $wallSec) * 100, 1)
  $avgRam = [math]::Round(($samples | Measure-Object { $_[1] } -Average).Average, 1)
  Log ("steady state: avg CPU {0}% | avg RAM {1} MB | samples {2}" -f $cpuPct, $avgRam, $samples.Count)
  # child processes (renderer, GPU, tesseract worker thread stays in-proc)
  $all = Get-Process electron -ErrorAction SilentlyContinue
  $totalRam = [math]::Round(($all | Measure-Object WorkingSet64 -Sum).Sum / 1MB, 1)
  Log ("all Electron processes combined RAM: {0} MB ({1} processes)" -f $totalRam, $all.Count)
}

# ---- screenshot overlay (clamp to visible screen area) ----
$r = New-Object Win32+RECT
[Win32]::GetWindowRect($overlayHwnd, [ref]$r) | Out-Null
[Win32]::SetForegroundWindow($overlayHwnd) | Out-Null
Start-Sleep -Milliseconds 600
Add-Type -AssemblyName System.Drawing
$srcX = [Math]::Max(0, [int]$r.Left)
$srcY = [Math]::Max(0, [int]$r.Top)
$bmp = New-Object System.Drawing.Bitmap ([int]$r.Right - [int]$r.Left), ([int]$r.Bottom - [int]$r.Top)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($srcX, $srcY, [Math]::Max(0, [int]$r.Left - $srcX), [Math]::Max(0, [int]$r.Top - $srcY), $bmp.Size)
$shot = Join-Path $OutDir "overlay-before-hop.png"
$bmp.Save($shot, [System.Drawing.Imaging.ImageFormat]::Png)
$shotJpg = Join-Path $OutDir "overlay-before-hop.jpg"
$bmp.Save($shotJpg, [System.Drawing.Imaging.ImageFormat]::Jpeg)
$g.Dispose(); $bmp.Dispose()
Log ("screenshot saved: {0}" -f $shot)

# ---- drive: hover first (overlay ignores mouse until it sees a move), then double-click hop ----
$cx = [int](($r.Left + $r.Right) / 2); $cy = [int](($r.Top + $r.Bottom) / 2)
[Win32]::SetCursorPos($cx, $cy) | Out-Null
Start-Sleep -Milliseconds 600
[Win32]::SetCursorPos($cx + 3, $cy + 2) | Out-Null
Start-Sleep -Milliseconds 600
$MOUSEEVENTF_LEFTDOWN = 0x02; $MOUSEEVENTF_LEFTUP = 0x04
[Win32]::mouse_event($MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 80
[Win32]::mouse_event($MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 80
[Win32]::mouse_event($MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 80
[Win32]::mouse_event($MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Seconds 3
$r2 = New-Object Win32+RECT
[Win32]::GetWindowRect($overlayHwnd, [ref]$r2) | Out-Null
$moved = ($r2.Left -ne $r.Left) -or ($r2.Top -ne $r.Top)
Log ("double-click hop: moved={0} (from {1},{2} to {3},{4})" -f $moved, $r.Left, $r.Top, $r2.Left, $r2.Top)

# ---- drive: global hotkey pause/resume (Ctrl+Alt+P) ----
$VK_CONTROL = 0x11; $VK_MENU = 0x12; $VK_P = 0x50
[Win32]::keybd_event($VK_CONTROL, 0, 0, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_MENU, 0, 0, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_P, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 80
[Win32]::keybd_event($VK_P, 0, 2, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_MENU, 0, 2, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_CONTROL, 0, 2, [UIntPtr]::Zero)
Start-Sleep -Seconds 2
[Win32]::keybd_event($VK_CONTROL, 0, 0, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_MENU, 0, 0, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_P, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 80
[Win32]::keybd_event($VK_P, 0, 2, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_MENU, 0, 2, [UIntPtr]::Zero)
[Win32]::keybd_event($VK_CONTROL, 0, 2, [UIntPtr]::Zero)
Log "sent pause + resume hotkey (verify in blip-app.log)"

$report | Out-File "$OutDir\report.txt"
Log "done."
Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
Log "test instance stopped"
