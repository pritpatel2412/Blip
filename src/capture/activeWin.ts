import { spawn, ChildProcessByStdio } from 'child_process';
import { Writable, Readable } from 'stream';
import readline from 'readline';

export interface WindowInfo {
  app: string;
  title: string;
  url?: string;
  processPath?: string;
  isFullscreen?: boolean;
}

// Persistent PowerShell helper reads one line from stdin and outputs JSON per line.
// Avoids spawning a new PowerShell process every 5 seconds (<0.1% CPU).
const PS_DAEMON_SCRIPT = `
Add-Type -TypeDefinition @"
using System;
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

public class WinForeground {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Auto)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);
    [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
}
"@ -ErrorAction SilentlyContinue

while ($null -ne ($line = [Console]::In.ReadLine())) {
    $h = [WinForeground]::GetForegroundWindow()
    if ($h -eq [IntPtr]::Zero) {
        [Console]::Out.WriteLine("{}")
        continue
    }
    $sb = New-Object System.Text.StringBuilder 512
    [WinForeground]::GetWindowText($h, $sb, 512) | Out-Null
    $procId = 0
    [WinForeground]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
    $p = Get-Process -Id $procId -ErrorAction SilentlyContinue

    $isFull = $false
    $rect = New-Object RECT
    if ([WinForeground]::GetWindowRect($h, [ref]$rect)) {
        $mon = [WinForeground]::MonitorFromWindow($h, 2)
        $mi = New-Object MONITORINFO
        $mi.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($mi)
        if ([WinForeground]::GetMonitorInfo($mon, [ref]$mi)) {
            if ($rect.Left -le $mi.rcMonitor.Left -and $rect.Top -le $mi.rcMonitor.Top -and $rect.Right -ge $mi.rcMonitor.Right -and $rect.Bottom -ge $mi.rcMonitor.Bottom) {
                $isFull = $true
            }
        }
    }

    $procPath = ""
    if ($p) {
        try { $procPath = $p.MainModule.FileName } catch { $procPath = "" }
    }

    $obj = [PSCustomObject]@{
        title = $sb.ToString()
        app = if ($p) { $p.ProcessName } else { "" }
        processPath = $procPath
        isFullscreen = $isFull
    }
    [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
}
`;

let psProc: ChildProcessByStdio<Writable, Readable, null> | null = null;
let psRl: readline.Interface | null = null;
let pendingResolver: ((val: WindowInfo | null) => void) | null = null;
let activeWinBlocked = false;

function ensurePsHelper(): boolean {
  if (process.platform !== 'win32') return false;
  if (psProc && !psProc.killed) return true;

  try {
    const encoded = Buffer.from(PS_DAEMON_SCRIPT, 'utf16le').toString('base64');
    const proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    });
    proc.unref();
    psProc = proc;

    psRl = readline.createInterface({ input: proc.stdout });
    psRl.on('line', (line) => {
      if (pendingResolver) {
        const resolve = pendingResolver;
        pendingResolver = null;
        try {
          const parsed = JSON.parse(line.trim());
          if (parsed && (parsed.app || parsed.title)) {
            resolve({
              app: parsed.app || 'unknown',
              title: parsed.title || '',
              processPath: parsed.processPath || undefined,
              isFullscreen: Boolean(parsed.isFullscreen)
            });
          } else {
            resolve(null);
          }
        } catch {
          resolve(null);
        }
      }
    });

    proc.on('exit', () => {
      psProc = null;
      psRl = null;
      if (pendingResolver) {
        pendingResolver(null);
        pendingResolver = null;
      }
    });

    return true;
  } catch {
    psProc = null;
    return false;
  }
}

async function queryPsHelper(): Promise<WindowInfo | null> {
  if (!ensurePsHelper() || !psProc) return null;
  if (pendingResolver) return null; // avoid overlapping queries

  return new Promise<WindowInfo | null>((resolve) => {
    const timeout = setTimeout(() => {
      if (pendingResolver === resolve) {
        pendingResolver = null;
        resolve(null);
      }
    }, 2000);
    if (timeout.unref) timeout.unref();

    pendingResolver = (val) => {
      clearTimeout(timeout);
      resolve(val);
    };

    try {
      psProc!.stdin.write('\n');
    } catch {
      clearTimeout(timeout);
      pendingResolver = null;
      resolve(null);
    }
  });
}

export async function getActiveWindow(): Promise<WindowInfo | null> {
  // 1. Try active-win first unless known blocked by AppLocker/policy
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

  // 2. Persistent Windows Win32 PowerShell helper (also detects fullscreen)
  return await queryPsHelper();
}

export function disposeActiveWin(): void {
  if (psRl) {
    psRl.close();
    psRl = null;
  }
  if (psProc) {
    try {
      psProc.kill();
    } catch {
      // Ignore
    }
    psProc = null;
  }
}
