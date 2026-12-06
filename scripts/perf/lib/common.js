// Shared harness helpers: launch the app with an isolated profile, wait, collect.
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const ELECTRON = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const RUNS_DIR = path.join(ROOT, 'scripts', 'perf', 'runs');

function ensureRunDir(name) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(RUNS_DIR, `${stamp}-${name}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Launch the app (dev layout — fast to rebuild) with an isolated userData dir.
// Returns { proc, runDir }. The app quits itself when autoQuitMin expires.
function seedConsent(userData) {
  // Fresh profiles open the onboarding dashboard window, which distorts idle
  // baselines (~+150 MB). Seed a settled profile (hasConsented) beforehand.
  const dbPath = path.join(userData, 'blip.db');
  if (fs.existsSync(dbPath)) return;
  try {
    const { initDatabase, closeDatabase } = require(path.join(ROOT, 'dist-electron', 'db', 'database.js'));
    const { saveSettings } = require(path.join(ROOT, 'dist-electron', 'db', 'settings.js'));
    return initDatabase(dbPath).then(() => {
      saveSettings({ hasConsented: true, captureIntervalSec: 5, ocrMinIntervalSec: 30 });
      return closeDatabase();
    });
  } catch (e) {
    return Promise.resolve();
  }
}

async function launchApp(opts = {}) {
  const {
    runDir,
    env = {},
    autoQuitMin = 10,
    args = []
  } = opts;
  const userData = path.join(runDir, 'userData');
  fs.mkdirSync(userData, { recursive: true });
  await seedConsent(userData);
  const fullEnv = {
    ...process.env,
    BLIP_USER_DATA_DIR: userData,
    BLIP_PERF_DIR: runDir,
    BLIP_PERF_AUTO_QUIT_MIN: String(autoQuitMin),
    ...env
  };
  delete fullEnv.ELECTRON_RUN_AS_NODE;
  const proc = spawn(ELECTRON, [ROOT, ...args], {
    env: fullEnv,
    stdio: ['ignore', 'ignore', 'ignore'],
    windowsHide: true
  });
  return { proc, runDir, userData };
}

function waitForExit(proc, timeoutMs = 15 * 60 * 1000) {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      try { proc.kill(); } catch {}
      resolve(false);
    }, timeoutMs);
    proc.on('exit', () => {
      clearTimeout(t);
      resolve(true);
    });
  });
}

function killTree(proc) {
  try {
    execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {}
}

function readCsv(file) {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf-8').trim().split('\n');
  if (lines.length < 2) return [];
  const header = lines[0].split(',');
  return lines.slice(1).map((l) => {
    const cells = l.split(',');
    const row = {};
    header.forEach((h, i) => { row[h] = cells[i]; });
    return row;
  });
}

function p95(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

function avg(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// Aggregate a metrics.csv into one row per sample timestamp (sum CPU%, sum RAM).
function aggregateMetrics(runDir) {
  const rows = readCsv(path.join(runDir, 'metrics.csv'));
  const byTs = new Map();
  for (const r of rows) {
    const key = r.ts;
    if (!byTs.has(key)) byTs.set(key, { ts: Number(r.ts), offsetMs: Number(r.offsetMs), cpuPct: 0, memMB: 0, procs: new Set() });
    const agg = byTs.get(key);
    agg.cpuPct += Number(r.cpuPct) || 0;
    agg.memMB += Number(r.memMB ?? r.memKB) || 0; // memMB (new) / memKB (legacy runs)
    agg.procs.add(r.pid);
  }
  return [...byTs.values()].sort((a, b) => a.ts - b.ts);
}

// Machine-relative CPU: app CPU time delta / wall time / logical processors.
function machineCpuPct(proc, logicalProcessors, sampleMs = 2000) {
  return new Promise((resolve) => {
    const before = processCPUTime(proc.pid);
    setTimeout(() => {
      const after = processCPUTime(proc.pid);
      const wallMs = sampleMs;
      const delta = after - before; // ms of CPU across all threads
      resolve((delta / wallMs / logicalProcessors) * 100);
    }, sampleMs);
  });
}

function processCPUTime(pid) {
  try {
    const out = execFileSync('powershell', [
      '-NoProfile', '-Command',
      `(Get-Process -Id ${pid} -ErrorAction SilentlyContinue).TotalProcessorTime.TotalMilliseconds`
    ], { encoding: 'utf-8' });
    return Number(out.trim()) || 0;
  } catch {
    return 0;
  }
}

function logicalProcessors() {
  try {
    const out = execFileSync('powershell', [
      '-NoProfile', '-Command',
      '(Get-CimInstance Win32_ComputerSystem).NumberOfLogicalProcessors'
    ], { encoding: 'utf-8' });
    return Number(out.trim()) || 1;
  } catch {
    return 1;
  }
}

module.exports = {
  ROOT,
  ELECTRON,
  RUNS_DIR,
  ensureRunDir,
  launchApp,
  waitForExit,
  killTree,
  readCsv,
  p95,
  avg,
  aggregateMetrics,
  machineCpuPct,
  logicalProcessors
};
