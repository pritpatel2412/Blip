import { spawn, ChildProcessByStdio } from 'child_process';
import { Writable, Readable } from 'stream';
import readline from 'readline';
import { logger } from '../main/logger';
import { perfEvent, isPerfEnabled } from '../main/perf/perfInstrument';
import type { ConsentStoreEntry } from './callAwareness';

export interface WindowInfo {
  app: string;
  title: string;
  url?: string;
  processPath?: string;
  pid?: number;
  isFullscreen?: boolean;
  isPrivateBrowser?: boolean;
  uiaOutcome?: string;
  isMinimized?: boolean;
  consentEntries?: ConsentStoreEntry[];
  consentReadFailed?: boolean;
}

export interface ForegroundOcrResult {
  app: string;
  title: string;
  processPath?: string;
  text: string;
  skipped?: boolean;
}

export const WIN_BLIP_PRIVACY_CS = `
using System;
using System.Collections.Generic;
using System.Windows.Automation;

public class WinBlipPrivacy {
    public static string LastOutcome = "none";
    private static readonly Dictionary<long, bool> _cache = new Dictionary<long, bool>();
    private static readonly Dictionary<long, long> _failClosedUntil = new Dictionary<long, long>();
    private static readonly HashSet<string> _browsers = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        "chrome", "msedge", "brave", "firefox", "opera", "vivaldi", "waterfox", "arc", "chromium", "floorp", "librewolf"
    };

    public static bool IsBrowserApp(string appName) {
        if (string.IsNullOrEmpty(appName)) return false;
        string cleanApp = appName.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)
            ? appName.Substring(0, appName.Length - 4)
            : appName;
        return _browsers.Contains(cleanApp);
    }

    public static void ClearCache() {
        _cache.Clear();
        _failClosedUntil.Clear();
    }

    private static bool TitleHasPrivateMarker(string s) {
        if (string.IsNullOrEmpty(s)) return false;
        string lower = s.ToLowerInvariant().Replace('\\u2013', '-').Replace('\\u2014', '-').Trim();
        if (lower.Contains("incognito") || lower.Contains("inprivate") || lower.Contains("private browsing") || lower.Contains("private window")) {
            return true;
        }
        return lower.EndsWith("(private)") || lower.EndsWith("[private]") || lower.EndsWith("- private");
    }

    private static bool IsPrivateButtonOrMenu(string s) {
        if (string.IsNullOrEmpty(s)) return false;
        string t = s.Trim();
        return t.Equals("Incognito", StringComparison.OrdinalIgnoreCase) ||
               t.StartsWith("Incognito", StringComparison.OrdinalIgnoreCase) ||
               t.IndexOf("InPrivate", StringComparison.OrdinalIgnoreCase) >= 0 ||
               t.IndexOf("Private browsing", StringComparison.OrdinalIgnoreCase) >= 0 ||
               t.IndexOf("Private window", StringComparison.OrdinalIgnoreCase) >= 0 ||
               t.Equals("Private", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsPrivateBrowserWindow(IntPtr hwnd, string appName, string win32Title) {
        return IsPrivateBrowserWindow(hwnd, appName, win32Title, 200, 40, true);
    }

    public static bool IsPrivateBrowserWindow(IntPtr hwnd, string appName, string win32Title, int maxMs, int maxNodes, bool useCache) {
        LastOutcome = "non-browser";
        if (hwnd == IntPtr.Zero || !IsBrowserApp(appName)) return false;
        if (TitleHasPrivateMarker(win32Title)) {
            LastOutcome = "title-private";
            return true;
        }

        long key = hwnd.ToInt64();
        if (useCache) {
            bool cached;
            if (_cache.TryGetValue(key, out cached)) {
                LastOutcome = cached ? "cached-private" : "cached-ok";
                return cached;
            }
            long untilTicks;
            if (_failClosedUntil.TryGetValue(key, out untilTicks)) {
                if (DateTime.UtcNow.Ticks < untilTicks) {
                    LastOutcome = "cached-fail-closed";
                    return true;
                }
                _failClosedUntil.Remove(key);
            }
        }

        bool detected = false;
        bool capHit = false;
        bool uiaError = false;
        string capReason = "fail-closed-time-cap";
        try {
            AutomationElement root = AutomationElement.FromHandle(hwnd);
            if (root == null) {
                uiaError = true;
            } else {
                string rootName = "";
                try { rootName = root.Current.Name ?? ""; } catch {}
                if (TitleHasPrivateMarker(rootName)) {
                    detected = true;
                } else {
                    var sw = System.Diagnostics.Stopwatch.StartNew();
                    var q = new Queue<Tuple<AutomationElement, int>>();
                    q.Enqueue(Tuple.Create(root, 0));
                    int visited = 0;
                    while (q.Count > 0 && visited < maxNodes && sw.ElapsedMilliseconds < maxMs && !detected) {
                        var cur = q.Dequeue();
                        var el = cur.Item1;
                        int d = cur.Item2;
                        visited++;
                        ControlType ct = null;
                        string nm = "";
                        try {
                            ct = el.Current.ControlType;
                            nm = el.Current.Name ?? "";
                        } catch { continue; }
                        if (ct == ControlType.Document) continue;
                        if (d > 0 && (ct == ControlType.Pane || ct == ControlType.Window) && TitleHasPrivateMarker(nm)) {
                            detected = true;
                            break;
                        }
                        if ((ct == ControlType.Button || ct == ControlType.MenuItem) && IsPrivateButtonOrMenu(nm)) {
                            detected = true;
                            break;
                        }
                        if (d < 4) {
                            if (sw.ElapsedMilliseconds >= maxMs) {
                                capHit = true;
                                break;
                            }
                            AutomationElement child = null;
                            try { child = TreeWalker.ControlViewWalker.GetFirstChild(el); } catch {}
                            while (child != null) {
                                if (sw.ElapsedMilliseconds >= maxMs) {
                                    capHit = true;
                                    break;
                                }
                                q.Enqueue(Tuple.Create(child, d + 1));
                                try { child = TreeWalker.ControlViewWalker.GetNextSibling(child); } catch { child = null; }
                            }
                            if (capHit) break;
                        }
                    }
                    if (!detected && sw.ElapsedMilliseconds >= maxMs) {
                        capHit = true;
                        capReason = "fail-closed-time-cap";
                    } else if (!detected && visited >= maxNodes && q.Count > 0) {
                        capHit = true;
                        capReason = "fail-closed-node-cap";
                    }
                }
            }
        } catch {
            uiaError = true;
        }

        // Fail closed: if traversal hits the time/node cap or UIA errors, treat browser window as private (skip capture)
        if (!detected && (capHit || uiaError)) {
            LastOutcome = uiaError ? "fail-closed-uia-error" : capReason;
            if (useCache) {
                if (_failClosedUntil.Count >= 64) _failClosedUntil.Clear();
                _failClosedUntil[key] = DateTime.UtcNow.Ticks + TimeSpan.TicksPerSecond * 15;
            }
            return true;
        }

        LastOutcome = detected ? "uia-private" : "ok";

        if (useCache) {
            if (_cache.Count >= 64) _cache.Clear();
            _cache[key] = detected;
            _failClosedUntil.Remove(key);
        }
        return detected;
    }
}
`;

// Persistent PowerShell helper handles both fast Win32 active-window reads (~1.6ms)
// and lazy WinRT Windows.Media.Ocr recognition (~60ms, zero WASM heap in Electron).
// Protocol: "<reqId>|WIN", "<reqId>|OCR|<base64>", "<reqId>|OCR_WIN|<maxWidth>"
const PS_DAEMON_SCRIPT = `
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

[StructLayout(LayoutKind.Sequential)]
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

[StructLayout(LayoutKind.Sequential)]
public struct MONITORINFO {
    public int cbSize;
    public RECT rcMonitor;
    public RECT rcWork;
    public uint dwFlags;
}

public class WinBlip {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Auto)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);
    [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] public static extern IntPtr GetCurrentProcess();
    [DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(IntPtr hProcess);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern bool QueryFullProcessImageName(IntPtr hProcess, int flags, StringBuilder exeName, ref int size);

    public static void TrimMemory() {
        try { EmptyWorkingSet(GetCurrentProcess()); } catch {}
    }

    public static void GetProcInfo(uint pid, out string path, out string app) {
        path = "";
        app = "";
        if (pid == 0) return;
        IntPtr h = OpenProcess(0x1000, false, pid);
        if (h != IntPtr.Zero) {
            try {
                StringBuilder sb = new StringBuilder(512);
                int sz = sb.Capacity;
                if (QueryFullProcessImageName(h, 0, sb, ref sz)) {
                    path = sb.ToString();
                    app = Path.GetFileNameWithoutExtension(path);
                }
            } finally {
                CloseHandle(h);
            }
        }
    }

    public static byte[] CaptureRectBmp(int x, int y, int w, int h, int maxW) {
        using (Bitmap src = new Bitmap(w, h, PixelFormat.Format32bppPArgb))
        using (Graphics g = Graphics.FromImage(src)) {
            g.CopyFromScreen(x, y, 0, 0, new Size(w, h), CopyPixelOperation.SourceCopy);
            Bitmap target = src;
            Bitmap scaled = null;
            if (w > maxW) {
                int outW = maxW;
                int outH = Math.Max(1, (int)Math.Round(h * ((double)maxW / w)));
                scaled = new Bitmap(outW, outH, PixelFormat.Format32bppPArgb);
                using (Graphics gs = Graphics.FromImage(scaled)) {
                    gs.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.Bilinear;
                    gs.DrawImage(src, 0, 0, outW, outH);
                }
                target = scaled;
            }
            try {
                using (MemoryStream ms = new MemoryStream()) {
                    target.Save(ms, ImageFormat.Bmp);
                    return ms.ToArray();
                }
            } finally {
                if (scaled != null) scaled.Dispose();
            }
        }
    }
}
"@ -ReferencedAssemblies System.Drawing -ErrorAction SilentlyContinue

[void][WinBlip]::SetProcessDPIAware()
[WinBlip]::TrimMemory()

Add-Type -TypeDefinition @"
${WIN_BLIP_PRIVACY_CS}
"@ -ReferencedAssemblies UIAutomationClient, UIAutomationTypes -ErrorAction SilentlyContinue

[WinBlip]::TrimMemory()

$script:ocrReady = $false
$script:ocrFailed = $false
$script:ocrEngine = $null
$script:decM = $null
$script:bmpM = $null
$script:ocrM = $null
$script:ocrCount = 0
$script:consentLastTick = [long]-100000
$script:consentCachedEntries = @()
$script:consentCachedFailed = $false

function Read-ConsentStoreCached {
    $nowTicks = [Environment]::TickCount64
    if (($nowTicks - $script:consentLastTick) -lt 5000) {
        return @{ entries = $script:consentCachedEntries; failed = $script:consentCachedFailed }
    }
    $script:consentLastTick = $nowTicks
    $basePath = "Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore"
    $entries = New-Object System.Collections.ArrayList
    $failed = $false
    try {
        foreach ($cap in @('microphone', 'webcam')) {
            $capKey = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("$basePath\\$cap")
            if ($null -eq $capKey) { continue }
            try {
                foreach ($subName in $capKey.GetSubKeyNames()) {
                    if ($subName -eq 'NonPackaged') {
                        $npKey = $capKey.OpenSubKey('NonPackaged')
                        if ($null -ne $npKey) {
                            try {
                                foreach ($appKeyName in $npKey.GetSubKeyNames()) {
                                    $ak = $npKey.OpenSubKey($appKeyName)
                                    if ($null -ne $ak) {
                                        try {
                                            $st = $ak.GetValue('LastUsedTimeStart', $null)
                                            $sp = $ak.GetValue('LastUsedTimeStop', $null)
                                            if ($null -ne $st -and $null -ne $sp -and [long]$st -gt 0 -and [long]$sp -eq 0) {
                                                [void]$entries.Add([PSCustomObject]@{
                                                    capability = $cap
                                                    keyName = $appKeyName
                                                    startFileTime = [string]$st
                                                    stopFileTime = [string]$sp
                                                    isPackaged = $false
                                                })
                                            }
                                        } finally { $ak.Dispose() }
                                    }
                                }
                            } finally { $npKey.Dispose() }
                        }
                    } else {
                        $pk = $capKey.OpenSubKey($subName)
                        if ($null -ne $pk) {
                            try {
                                $st = $pk.GetValue('LastUsedTimeStart', $null)
                                $sp = $pk.GetValue('LastUsedTimeStop', $null)
                                if ($null -ne $st -and $null -ne $sp -and [long]$st -gt 0 -and [long]$sp -eq 0) {
                                    [void]$entries.Add([PSCustomObject]@{
                                        capability = $cap
                                        keyName = $subName
                                        startFileTime = [string]$st
                                        stopFileTime = [string]$sp
                                        isPackaged = $true
                                    })
                                }
                            } finally { $pk.Dispose() }
                        }
                    }
                }
            } finally { $capKey.Dispose() }
        }
    } catch {
        $failed = $true
    }
    $script:consentCachedEntries = @($entries)
    $script:consentCachedFailed = $failed
    return @{ entries = $script:consentCachedEntries; failed = $script:consentCachedFailed }
}

function Ensure-WinRtOcr {
    if ($script:ocrReady) { return $true }
    if ($script:ocrFailed) { return $false }
    try {
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
        [void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
        $script:ocrEngine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
        if ($null -eq $script:ocrEngine) {
            $script:ocrFailed = $true
            return $false
        }
        $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1')
        })[0]
        $script:decM = $asTaskGeneric.MakeGenericMethod([Windows.Graphics.Imaging.BitmapDecoder])
        $script:bmpM = $asTaskGeneric.MakeGenericMethod([Windows.Graphics.Imaging.SoftwareBitmap])
        $script:ocrM = $asTaskGeneric.MakeGenericMethod([Windows.Media.Ocr.OcrResult])
        $script:ocrReady = $true
        [WinBlip]::TrimMemory()
        return $true
    } catch {
        $script:ocrFailed = $true
        return $false
    }
}

function Run-OcrBytes([byte[]]$imgBytes) {
    $mem = New-Object System.IO.MemoryStream (,$imgBytes)
    $sbmp = $null
    $ras = $null
    try {
        $ras = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($mem)
        $t1 = $script:decM.Invoke($null, @([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)))
        $t1.Wait()
        $t2 = $script:bmpM.Invoke($null, @($t1.Result.GetSoftwareBitmapAsync()))
        $t2.Wait()
        $sbmp = $t2.Result
        $t3 = $script:ocrM.Invoke($null, @($script:ocrEngine.RecognizeAsync($sbmp)))
        $t3.Wait()
        $txt = $t3.Result.Text
        if ($null -eq $txt) { return "" }
        return [regex]::Replace($txt, '[\\x00-\\x1f\\x7f]', ' ')
    } finally {
        if ($null -ne $sbmp) { $sbmp.Dispose() }
        if ($null -ne $ras) { try { $ras.Dispose() } catch {} }
        $mem.Dispose()
        if ((++$script:ocrCount % 5) -eq 0) {
            [System.GC]::Collect(1, [System.GCCollectionMode]::Optimized)
        }
        [WinBlip]::TrimMemory()
    }
}

function Read-FgMeta {
    $h = [WinBlip]::GetForegroundWindow()
    if ($h -eq [IntPtr]::Zero) { return $null }
    $sb = New-Object System.Text.StringBuilder 512
    [void][WinBlip]::GetWindowText($h, $sb, 512)
    $procId = [uint32]0
    [void][WinBlip]::GetWindowThreadProcessId($h, [ref]$procId)
    $procPath = ""
    $appName = ""
    [WinBlip]::GetProcInfo($procId, [ref]$procPath, [ref]$appName)
    if (-not $appName -and $procId -gt 0) {
        $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($p) { $appName = $p.ProcessName }
    }
    $rect = New-Object RECT
    $isFull = $false
    $isMinimized = [WinBlip]::IsIconic($h)
    $cx = 0; $cy = 0; $cw = 0; $ch = 0
    $gotRect = $false
    try {
        # Prefer DWMWA_EXTENDED_FRAME_BOUNDS (9) on Win10/11 to exclude invisible drop-shadow padding
        $hr = [WinBlip]::DwmGetWindowAttribute($h, 9, [ref]$rect, [System.Runtime.InteropServices.Marshal]::SizeOf($rect))
        if ($hr -eq 0 -and $rect.Right -gt $rect.Left -and $rect.Bottom -gt $rect.Top) {
            $gotRect = $true
        }
    } catch {}
    if (-not $gotRect) {
        $gotRect = [WinBlip]::GetWindowRect($h, [ref]$rect)
    }
    if (-not $isMinimized -and $gotRect -and $rect.Left -gt -28000) {
        $mon = [WinBlip]::MonitorFromWindow($h, 2)
        $mi = New-Object MONITORINFO
        $mi.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($mi)
        if ([WinBlip]::GetMonitorInfo($mon, [ref]$mi)) {
            if ($rect.Left -le $mi.rcMonitor.Left -and $rect.Top -le $mi.rcMonitor.Top -and $rect.Right -ge $mi.rcMonitor.Right -and $rect.Bottom -ge $mi.rcMonitor.Bottom) {
                $isFull = $true
            }
        }
        $vsX = [WinBlip]::GetSystemMetrics(76)
        $vsY = [WinBlip]::GetSystemMetrics(77)
        $vsW = [WinBlip]::GetSystemMetrics(78)
        $vsH = [WinBlip]::GetSystemMetrics(79)
        if ($vsW -ge 40 -and $vsH -ge 40) {
            $cx = [Math]::Max($vsX, $rect.Left)
            $cy = [Math]::Max($vsY, $rect.Top)
            $cr = [Math]::Min($vsX + $vsW, $rect.Right)
            $cb = [Math]::Min($vsY + $vsH, $rect.Bottom)
            $cw = $cr - $cx
            $ch = $cb - $cy
        }
    }
    $rawTitle = $sb.ToString()
    $isPrivate = $false
    $uiaOutcome = "non-browser"
    try {
        $isPrivate = [WinBlipPrivacy]::IsPrivateBrowserWindow($h, $appName, $rawTitle)
        $uiaOutcome = [WinBlipPrivacy]::LastOutcome
    } catch {
        if (($appName -replace '\\.exe$', '') -match '^(chrome|msedge|brave|firefox|opera|vivaldi|waterfox|arc|chromium|floorp|librewolf)$') {
            $isPrivate = $true
            $uiaOutcome = "fail-closed-exception"
        }
    }
    $cleanTitle = [regex]::Replace($rawTitle, '[\\x00-\\x1f\\x7f]', ' ')
    $cleanApp = [regex]::Replace([string]$appName, '[\\x00-\\x1f\\x7f]', ' ')
    $cleanPath = [regex]::Replace([string]$procPath, '[\\x00-\\x1f\\x7f]', ' ')
    return @{
        title = $cleanTitle
        app = $cleanApp
        processPath = $cleanPath
        pid = [int]$procId
        isFullscreen = $isFull
        isMinimized = $isMinimized
        isPrivate = $isPrivate
        uiaOutcome = $uiaOutcome
        x = $cx; y = $cy; w = $cw; h = $ch
    }
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
    if (-not $line) { continue }
    $parts = $line.Split('|', 3)
    $reqId = $parts[0]
    $cmd = if ($parts.Length -ge 2) { $parts[1] } else { 'WIN' }

    if ($cmd -eq 'WIN') {
        try {
            $wantCallCheck = ($parts.Length -ge 3 -and $parts[2] -eq '1')
            $meta = Read-FgMeta
            $consent = if ($wantCallCheck) { Read-ConsentStoreCached } else { @{ entries = @(); failed = $false } }
            if ($null -eq $meta) {
                [Console]::Out.WriteLine(('{"id":' + $reqId + '}'))
            } else {
                $obj = [PSCustomObject]@{
                    id = [int]$reqId
                    title = $meta.title
                    app = $meta.app
                    processPath = $meta.processPath
                    pid = $meta.pid
                    isFullscreen = $meta.isFullscreen
                    isMinimized = $meta.isMinimized
                    isPrivate = $meta.isPrivate
                    uiaOutcome = $meta.uiaOutcome
                    consentEntries = $consent.entries
                    consentReadFailed = $consent.failed
                }
                [Console]::Out.WriteLine(($obj | ConvertTo-Json -Depth 4 -Compress))
            }
        } catch {
            [Console]::Out.WriteLine(('{"id":' + $reqId + '}'))
        }
    } elseif ($cmd -eq 'OCR') {
        try {
            if (-not (Ensure-WinRtOcr) -or $parts.Length -lt 3 -or -not $parts[2]) {
                [Console]::Out.WriteLine(('{"id":' + $reqId + ',"ok":false}'))
                continue
            }
            $bytes = [Convert]::FromBase64String($parts[2])
            $txt = Run-OcrBytes $bytes
            $obj = [PSCustomObject]@{ id = [int]$reqId; ok = $true; text = $txt }
            [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
        } catch {
            [Console]::Out.WriteLine(('{"id":' + $reqId + ',"ok":false}'))
        }
    } elseif ($cmd -eq 'OCR_WIN') {
        try {
            $maxW = if ($parts.Length -ge 3 -and $parts[2]) { [int]$parts[2] } else { 960 }
            $meta = Read-FgMeta
            if ($null -eq $meta -or $meta.isPrivate -or $meta.isMinimized) {
                $skipReason = if ($null -ne $meta -and $meta.isPrivate) { 'private' } elseif ($null -ne $meta -and $meta.isMinimized) { 'minimized' } else { 'unavailable' }
                [Console]::Out.WriteLine(('{"id":' + $reqId + ',"ok":true,"skipped":true,"reason":"' + $skipReason + '"}'))
                continue
            }
            if ($meta.w -lt 40 -or $meta.h -lt 40) {
                [Console]::Out.WriteLine(('{"id":' + $reqId + ',"ok":false,"reason":"rect-unavailable"}'))
                continue
            }
            if (-not (Ensure-WinRtOcr)) {
                [Console]::Out.WriteLine(('{"id":' + $reqId + ',"ok":false}'))
                continue
            }
            $bmpBytes = [WinBlip]::CaptureRectBmp([int]$meta.x, [int]$meta.y, [int]$meta.w, [int]$meta.h, $maxW)
            $txt = Run-OcrBytes $bmpBytes
            $obj = [PSCustomObject]@{
                id = [int]$reqId
                ok = $true
                app = $meta.app
                title = $meta.title
                processPath = $meta.processPath
                text = $txt
            }
            [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
        } catch {
            [Console]::Out.WriteLine(('{"id":' + $reqId + ',"ok":false}'))
        }
    }
}
`;

let psProc: ChildProcessByStdio<Writable, Readable, null> | null = null;
let psRl: readline.Interface | null = null;
let psNextId = 1;
const psPending = new Map<number, (payload: any) => void>();
let psQueue: Promise<void> = Promise.resolve();
let psWarmed = false;
let activeWinBlocked = false;

export function parsePsDaemonLine(line: string): any | null {
  try {
    const sanitized = line.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!sanitized) return null;
    return JSON.parse(sanitized);
  } catch {
    return null;
  }
}

const PS_STDIN_BOOTSTRAP =
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Invoke-Expression([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadLine())))';

function ensurePsHelper(): boolean {
  if (process.platform !== 'win32') return false;
  if (psProc && !psProc.killed) return true;

  try {
    // Pass script over stdin rather than -EncodedCommand so Windows's 32KB command-line cap never triggers ENAMETOOLONG.
    const proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_STDIN_BOOTSTRAP], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    });
    proc.stdin.on('error', () => {
      // Handled via exit/pending timeout
    });
    proc.stdin.write(`${Buffer.from(PS_DAEMON_SCRIPT, 'utf8').toString('base64')}\n`);
    proc.unref();
    psProc = proc;

    psRl = readline.createInterface({ input: proc.stdout });
    psRl.on('line', (line) => {
      const parsed = parsePsDaemonLine(line);
      if (!parsed) return;
      psWarmed = true;
      const reqId = Number(parsed?.id);
      const cb = psPending.get(reqId);
      if (cb) {
        psPending.delete(reqId);
        cb(parsed);
      }
    });

    proc.on('exit', () => {
      psProc = null;
      psRl = null;
      psWarmed = false;
      for (const [, cb] of psPending) {
        cb(null);
      }
      psPending.clear();
    });

    return true;
  } catch (err) {
    logger.warn('[ActiveWin] Failed to spawn PowerShell helper:', err);
    psProc = null;
    return false;
  }
}

function sendPsCommand<T>(command: string, timeoutMs: number): Promise<T | null> {
  const run = () =>
    new Promise<T | null>((resolve) => {
      if (!ensurePsHelper() || !psProc) {
        resolve(null);
        return;
      }

      const id = psNextId++;
      const timer = setTimeout(() => {
        if (psPending.delete(id)) {
          resolve(null);
        }
      }, timeoutMs);
      if (timer.unref) timer.unref();

      psPending.set(id, (val) => {
        clearTimeout(timer);
        resolve(val as T | null);
      });

      try {
        psProc.stdin.write(`${id}|${command}\n`);
      } catch {
        clearTimeout(timer);
        psPending.delete(id);
        resolve(null);
      }
    });

  const resultPromise = psQueue.then(run, run);
  psQueue = resultPromise.then(
    () => undefined,
    () => undefined
  );
  return resultPromise;
}

/** Pre-warms the Windows PowerShell helper asynchronously off the capture tick. */
export function warmActiveWin(): void {
  if (process.platform === 'win32') {
    void sendPsCommand('WIN', 10000);
  }
}

async function queryPsHelper(includeCallCheck: boolean): Promise<WindowInfo | null> {
  const parsed = await sendPsCommand<any>(includeCallCheck ? 'WIN|1' : 'WIN|0', 2500);
  if (parsed && (parsed.app || parsed.title)) {
    return {
      app: parsed.app || 'unknown',
      title: parsed.title || '',
      processPath: parsed.processPath || undefined,
      pid: typeof parsed.pid === 'number' && parsed.pid > 0 ? parsed.pid : undefined,
      isFullscreen: Boolean(parsed.isFullscreen),
      isMinimized: Boolean(parsed.isMinimized),
      isPrivateBrowser: Boolean(parsed.isPrivate),
      uiaOutcome: typeof parsed.uiaOutcome === 'string' ? parsed.uiaOutcome : undefined,
      consentEntries: Array.isArray(parsed.consentEntries) ? parsed.consentEntries : undefined,
      consentReadFailed: Boolean(parsed.consentReadFailed)
    };
  }
  return null;
}

export async function runWinRtOcrBuffer(imageBuffer: Buffer): Promise<string | null> {
  if (process.platform !== 'win32' || !imageBuffer || imageBuffer.length === 0) {
    return null;
  }
  const b64 = imageBuffer.toString('base64');
  const parsed = await sendPsCommand<{ ok?: boolean; text?: string }>(`OCR|${b64}`, 12000);
  if (parsed?.ok) {
    return typeof parsed.text === 'string' ? parsed.text : '';
  }
  return null;
}

export async function captureAndOcrForegroundWin(maxWidth: number = 960): Promise<ForegroundOcrResult | null> {
  if (process.platform !== 'win32') return null;
  const start = isPerfEnabled() ? Date.now() : 0;
  const parsed = await sendPsCommand<{
    ok?: boolean;
    skipped?: boolean;
    app?: string;
    title?: string;
    processPath?: string;
    text?: string;
  }>(`OCR_WIN|${maxWidth}`, psWarmed ? 12000 : 22000);

  if (!parsed?.ok) return null;
  if (parsed.skipped) {
    return { app: '', title: '', text: '', skipped: true };
  }
  const cleaned = (parsed.text || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
  if (isPerfEnabled()) {
    perfEvent('ocr', Date.now() - start, cleaned.length ? 'winrt-win' : 'winrt-win-empty');
  }
  return {
    app: parsed.app || '',
    title: parsed.title || '',
    processPath: parsed.processPath || undefined,
    text: cleaned
  };
}

// Synthetic window cycling for perf scenarios (BLIP_PERF_FAKE_ACTIVITY=1).
// Deterministic, no real window stealing — drives window-change + OCR paths.
const FAKE_WINDOWS: Array<Omit<WindowInfo, 'url'> & { url?: string }> = [
  { app: 'Code.exe', title: 'petStateMachine.ts - Blip - Visual Studio Code', url: 'file:///D:/Pet/src' },
  { app: 'chrome.exe', title: 'SignPath Foundation — Code Signing - Google Chrome', url: 'https://about.signpath.io' },
  { app: 'chrome.exe', title: 'Blip Release v1.0.0 - Google Chrome', url: 'https://github.com/pritpatel2412/Blip/releases' },
  { app: 'notion.exe', title: 'Product Roadmap — Notion' },
  { app: 'OUTLOOK.EXE', title: 'Inbox — Outlook' },
  { app: 'Code.exe', title: 'perf-pass: soak test notes.md - Visual Studio Code', url: 'file:///D:/Pet/docs' },
  { app: 'WindowsTerminal.exe', title: 'npm run dist — Windows Terminal' },
  { app: 'slack.exe', title: 'general — Blip Workspace - Slack' },
  { app: 'chrome.exe', title: 'YouTube - Google Chrome', url: 'https://youtube.com' },
  { app: 'figma.exe', title: 'Blip design — Figma' },
  { app: 'Code.exe', title: 'captureManager.ts - Blip - Visual Studio Code', url: 'file:///D:/Pet/src' },
  { app: 'zoom.exe', title: 'Standup Meeting', url: '', isFullscreen: true },
  { app: 'chrome.exe', title: 'AWS Console - Google Chrome', url: 'https://console.aws.amazon.com' },
  { app: 'obsidian.exe', title: 'Daily Notes — Obsidian' },
  { app: 'Code.exe', title: 'database.ts - Blip - Visual Studio Code', url: 'file:///D:/Pet/src' },
  { app: 'excel.exe', title: 'Budget 2026.xlsx — Excel' },
  { app: 'chrome.exe', title: 'Stack Overflow - Google Chrome', url: 'https://stackoverflow.com' },
  { app: 'Code.exe', title: 'handlers.ts - Blip - Visual Studio Code', url: 'file:///D:/Pet/src' }
];

function getFakeActiveWindow(): WindowInfo | null {
  const now = Date.now();
  const idx = Math.floor(now / 7000) % FAKE_WINDOWS.length;
  const entry = FAKE_WINDOWS[idx];
  return {
    app: entry.app,
    title: entry.title,
    url: entry.url,
    processPath: `C:\\Program Files\\Fake\\${entry.app}`,
    isFullscreen: Boolean(entry.isFullscreen)
  };
}

export async function getActiveWindow(includeCallCheck: boolean = false): Promise<WindowInfo | null> {
  if (process.env.BLIP_PERF_FAKE_ACTIVITY === '1') {
    return getFakeActiveWindow();
  }

  // On Windows, our persistent Win32 daemon gives both exe path and isFullscreen without native-addon block risk.
  if (process.platform === 'win32') {
    return await queryPsHelper(includeCallCheck);
  }

  // Non-Windows fallback (macOS/Linux): use active-win unless unavailable
  if (!activeWinBlocked) {
    try {
      const activeWin = require('active-win');
      const result = await activeWin();
      if (result && (result.owner?.name || result.title)) {
        return {
          app: result.owner?.name || 'unknown',
          title: result.title || '',
          url: result.url,
          processPath: result.owner?.path,
          isFullscreen: false
        };
      }
    } catch (err: any) {
      if (err?.message?.includes('Application Control') || err?.code === 'ERR_DLOPEN_FAILED') {
        activeWinBlocked = true;
      }
    }
  }

  return null;
}

export function disposeActiveWin(): void {
  psWarmed = false;
  if (psRl) {
    psRl.close();
    psRl = null;
  }
  for (const [, cb] of psPending) {
    cb(null);
  }
  psPending.clear();
  if (psProc) {
    try {
      psProc.kill();
    } catch {
      // Ignore
    }
    psProc = null;
  }
}
