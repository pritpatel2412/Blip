import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn, execFileSync, execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const electronExe = path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron.exe');
const lcpus = os.cpus().length || 1;

function parseArgs(argv) {
  const out = {
    runs: 3,
    durationSec: 36,
    outFile: path.join(rootDir, 'docs', 'build', 'logs', 'perf-baseline-v1.0.5-main.json'),
    compare: ''
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--runs' && argv[i + 1]) out.runs = Number(argv[++i]);
    else if (argv[i] === '--duration' && argv[i + 1]) out.durationSec = Number(argv[++i]);
    else if (argv[i] === '--out' && argv[i + 1]) out.outFile = path.resolve(rootDir, argv[++i]);
    else if (argv[i] === '--compare' && argv[i + 1]) out.compare = path.resolve(rootDir, argv[++i]);
  }
  return out;
}

function avg(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function median(arr) {
  const valid = arr.filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b);
  if (!valid.length) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : Number(((valid[mid - 1] + valid[mid]) / 2).toFixed(2));
}

function p95(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

function readCsv(file) {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
  if (lines.length < 2) return [];
  const h = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const c = line.split(',');
    const o = {};
    h.forEach((k, i) => (o[k] = c[i]));
    return o;
  });
}

async function runScenario(name, extraEnv, durationSec) {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), `blip-v105-perf-${name}-`));
  const userData = path.join(runDir, 'userData');
  fs.mkdirSync(userData, { recursive: true });

  const { initDatabase, closeDatabase } = require(path.join(rootDir, 'dist-electron', 'db', 'database.js'));
  const { saveSettings } = require(path.join(rootDir, 'dist-electron', 'db', 'settings.js'));
  await initDatabase(path.join(userData, 'blip.db'));
  saveSettings({ hasConsented: true, captureIntervalSec: 5, ocrMinIntervalSec: 30 });
  await closeDatabase();

  const env = {
    ...process.env,
    BLIP_USER_DATA_DIR: userData,
    BLIP_PERF_DIR: runDir,
    BLIP_PERF_AUTO_QUIT_MIN: String(Number((durationSec / 60).toFixed(2))),
    ...extraEnv
  };
  delete env.ELECTRON_RUN_AS_NODE;

  const proc = spawn(electronExe, [rootDir], { env, stdio: 'ignore', windowsHide: true });
  const cpus = [];
  const rams = [];
  let exited = false;
  proc.once('exit', () => {
    exited = true;
  });

  const psScript = `
    $root = ${proc.pid};
    function Get-TreePids($r) {
      $all = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId -ErrorAction SilentlyContinue;
      $byP = @{};
      foreach ($p in $all) {
        $pp = [int]$p.ParentProcessId;
        if (-not $byP.ContainsKey($pp)) { $byP[$pp] = New-Object System.Collections.Generic.List[int] }
        $byP[$pp].Add([int]$p.ProcessId);
      }
      $seen = New-Object System.Collections.Generic.HashSet[int];
      $q = New-Object System.Collections.Generic.Queue[int];
      $q.Enqueue($r); [void]$seen.Add($r);
      while ($q.Count -gt 0) {
        $cur = $q.Dequeue();
        if ($byP.ContainsKey($cur)) {
          foreach ($c in $byP[$cur]) { if ($seen.Add($c)) { $q.Enqueue($c) } }
        }
      }
      return $seen;
    }
    $pids0 = Get-TreePids $root;
    $t0 = Get-Date;
    $c0 = @{};
    foreach ($id in $pids0) {
      $pr = Get-Process -Id $id -ErrorAction SilentlyContinue;
      if ($pr) { try { $c0[$id] = $pr.TotalProcessorTime.TotalMilliseconds } catch {} }
    }
    Start-Sleep -Milliseconds 1500;
    $pids1 = Get-TreePids $root;
    $t1 = Get-Date;
    $dCpu = 0.0; $memSum = 0L;
    foreach ($id in $pids1) {
      $pr = Get-Process -Id $id -ErrorAction SilentlyContinue;
      if ($pr) {
        try {
          $memSum += $pr.WorkingSet64;
          if ($c0.ContainsKey($id)) {
            $d = $pr.TotalProcessorTime.TotalMilliseconds - $c0[$id];
            if ($d -gt 0) { $dCpu += $d }
          }
        } catch {}
      }
    }
    $wall = ($t1 - $t0).TotalMilliseconds;
    $pct = if ($wall -gt 0) { [math]::Round(($dCpu / ($wall * ${lcpus})) * 100, 2) } else { 0 };
    Write-Output ("$pct $([math]::Round($memSum / 1MB, 1))")
  `.replace(/\s+/g, ' ').trim();

  await new Promise((r) => setTimeout(r, 9000));
  while (!exited) {
    try {
      const out = execFileSync('powershell', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' });
      const [cpu, ram] = out.trim().split(/\s+/).map(Number);
      if (Number.isFinite(cpu) && Number.isFinite(ram) && ram > 0) {
        cpus.push(cpu);
        rams.push(ram);
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 4000));
  }
  await new Promise((r) => setTimeout(r, 300));

  const events = readCsv(path.join(runDir, 'events.csv'));
  const kindMs = {};
  for (const e of events) {
    (kindMs[e.kind] = kindMs[e.kind] || []).push(Number(e.durationMs));
  }
  const overlayReady = events.find((e) => e.kind === 'overlay-ready');
  const p95s = Object.fromEntries(Object.entries(kindMs).map(([k, v]) => [k, Number(p95(v).toFixed(1))]));

  try {
    fs.rmSync(runDir, { recursive: true, force: true });
  } catch {}

  return {
    cpuAvgPct: Number(avg(cpus).toFixed(2)),
    cpuMaxPct: Number(Math.max(...cpus, 0).toFixed(2)),
    ramAvgMB: Number(avg(rams).toFixed(1)),
    ramMaxMB: Number(Math.max(...rams, 0).toFixed(1)),
    samples: cpus.length,
    coldStartOverlayMs: overlayReady ? Number(overlayReady.offsetMs) : null,
    p95s
  };
}

function measureAnimationFps() {
  const probeScript = path.join(os.tmpdir(), `blip-fps-probe-${process.pid}.js`);
  const probeUserDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-fps-user-'));
  const htmlFile = path.join(rootDir, 'dist', 'index.html').replace(/\\/g, '/');
  fs.writeFileSync(
    probeScript,
    `
const { app, BrowserWindow } = require('electron');
app.setPath('userData', ${JSON.stringify(probeUserDir)});
app.disableHardwareAcceleration();
const watchdog = setTimeout(() => { console.log('FPS:timeout'); app.exit(1); }, 15000);
if (watchdog.unref) watchdog.unref();
app.whenReady().then(async () => {
  const w = new BrowserWindow({
    width: 220,
    height: 230,
    transparent: true,
    frame: false,
    show: true,
    focusable: false,
    webPreferences: { backgroundThrottling: false }
  });
  await w.loadFile('${htmlFile}', { hash: 'overlay' });
  const fps = await w.webContents.executeJavaScript(\`new Promise((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    const tick = (now) => {
      frames++;
      if (now - t0 >= 2000) {
        resolve(Number(((frames * 1000) / (now - t0)).toFixed(1)));
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  })\`);
  clearTimeout(watchdog);
  console.log('FPS:' + fps);
  w.destroy();
  app.exit(0);
});`,
    'utf8'
  );
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  try {
    const out = execFileSync(electronExe, [probeScript], { env, encoding: 'utf8', timeout: 25000 });
    const m = out.match(/FPS:([0-9.]+)/);
    return m ? Number(m[1]) : null;
  } finally {
    try { fs.rmSync(probeScript, { force: true }); } catch {}
    try { fs.rmSync(probeUserDir, { recursive: true, force: true }); } catch {}
  }
}

const args = parseArgs(process.argv.slice(2));
if (!fs.existsSync(path.join(rootDir, 'dist', 'index.html')) || !fs.existsSync(path.join(rootDir, 'dist-electron', 'main', 'index.js'))) {
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
let gitCommit = 'unknown';
try {
  gitCommit = execSync('git rev-parse --short HEAD', { cwd: rootDir, encoding: 'utf8' }).trim();
} catch {}

const runs = [];
for (let i = 0; i < args.runs; i++) {
  console.log(`[perf] Run ${i + 1}/${args.runs} (${args.durationSec}s each idle/busy)...`);
  const idle = await runScenario('idle', {}, args.durationSec);
  const busy = await runScenario('busy', { BLIP_PERF_FAKE_ACTIVITY: '1' }, args.durationSec);
  const animationFps = measureAnimationFps();
  runs.push({ idle, busy, animationFps });
}

const summary = {
  version: pkg.version,
  commit: gitCommit,
  measuredAt: new Date().toISOString(),
  runsCount: runs.length,
  durationPerScenarioSec: args.durationSec,
  machine: {
    cpus: os.cpus()[0]?.model || 'unknown',
    cores: lcpus,
    totalMemGB: Number((os.totalmem() / 1024 ** 3).toFixed(1))
  },
  median: {
    idle: {
      cpuAvgPct: median(runs.map((r) => r.idle.cpuAvgPct)),
      ramAvgMB: median(runs.map((r) => r.idle.ramAvgMB)),
      coldStartOverlayMs: median(runs.map((r) => r.idle.coldStartOverlayMs))
    },
    busy: {
      cpuAvgPct: median(runs.map((r) => r.busy.cpuAvgPct)),
      ramAvgMB: median(runs.map((r) => r.busy.ramAvgMB)),
      coldStartOverlayMs: median(runs.map((r) => r.busy.coldStartOverlayMs))
    },
    animationFps: median(runs.map((r) => r.animationFps))
  },
  runs
};

if (args.compare) {
  const base = JSON.parse(fs.readFileSync(args.compare, 'utf8'));
  const checks = [
    { name: 'idle.cpuAvgPct', cur: summary.median.idle.cpuAvgPct, base: base.median.idle.cpuAvgPct, maxAllowed: Number((base.median.idle.cpuAvgPct * 1.05).toFixed(2)) },
    { name: 'idle.ramAvgMB', cur: summary.median.idle.ramAvgMB, base: base.median.idle.ramAvgMB, maxAllowed: Number((base.median.idle.ramAvgMB * 1.05).toFixed(1)) },
    { name: 'idle.coldStartOverlayMs', cur: summary.median.idle.coldStartOverlayMs, base: base.median.idle.coldStartOverlayMs, maxAllowed: Number((base.median.idle.coldStartOverlayMs * 1.05).toFixed(1)) },
    { name: 'busy.ramAvgMB', cur: summary.median.busy.ramAvgMB, base: base.median.busy.ramAvgMB, maxAllowed: Number((base.median.busy.ramAvgMB * 1.05).toFixed(1)) }
  ];
  const failures = checks.filter((c) => typeof c.cur === 'number' && typeof c.base === 'number' && c.cur > c.maxAllowed);
  summary.comparison = { baselineCommit: base.commit, baselineVersion: base.version, tolerancePct: 5, checks, passed: failures.length === 0 };
}

fs.mkdirSync(path.dirname(args.outFile), { recursive: true });
fs.writeFileSync(args.outFile, JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify(summary.median, null, 2));
if (summary.comparison && !summary.comparison.passed) {
  console.error('PERF REGRESSION FAILED (>5%):', JSON.stringify(summary.comparison.failures || summary.comparison.checks, null, 2));
  process.exit(1);
}
