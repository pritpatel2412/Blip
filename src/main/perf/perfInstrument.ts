// Env-gated performance instrumentation (BLIP_PERF_DIR=<dir>).
// Zero cost when the env var is absent: every exported function is a no-op.
//
// Outputs (inside BLIP_PERF_DIR):
//   metrics.csv : every 30s — per-process CPU/RAM from app.getAppMetrics()
//   events.csv  : startup markers, tick/OCR/DB timings, renderer long tasks
//   trace.json  : Chromium contentTracing capture (if BLIP_PERF_TRACE_SECS set)
import fs from 'fs';
import path from 'path';

interface PerfState {
  dir: string;
  baseTs: number;
  metricsPath: string;
  eventsPath: string;
  eventBuffer: string[];
  app: any | null; // Electron app (lazy — must not import 'electron' under plain Node tests)
}

let state: PerfState | null = null;

function getApp(): any | null {
  if (state && !state.app) {
    try {
      const electron = require('electron');
      state.app = electron?.app || null;
    } catch {
      state.app = null;
    }
  }
  return state?.app || null;
}

function safeWrite(file: string, line: string) {
  try {
    fs.appendFileSync(file, line, 'utf-8');
  } catch {
    // Disk busy — drop the sample rather than jank the app
  }
}

export function initPerfInstrument(): void {
  const dir = process.env.BLIP_PERF_DIR;
  if (!dir) return;
  try {
    fs.mkdirSync(dir, { recursive: true });
    state = {
      dir,
      baseTs: Date.now(),
      metricsPath: path.join(dir, 'metrics.csv'),
      eventsPath: path.join(dir, 'events.csv'),
      eventBuffer: [],
      app: null
    };
    if (!fs.existsSync(state.metricsPath)) {
      fs.writeFileSync(state.metricsPath, 'ts,offsetMs,pid,type,cpuPct,memMB\n', 'utf-8');
    }
    if (!fs.existsSync(state.eventsPath)) {
      fs.writeFileSync(state.eventsPath, 'ts,offsetMs,kind,durationMs,note\n', 'utf-8');
    }

    const app = getApp();
    if (app) {
      app.on('before-quit', () => flushPerf());
    }

    const timer = setInterval(() => sampleMetrics(), 30_000);
    if (timer.unref) timer.unref();
    perfEvent('start-main', 0, 'instrumentation init');
  } catch {
    state = null;
  }
}

export function perfEvent(kind: string, durationMs: number, note: string = ''): void {
  if (!state) return;
  const ts = Date.now();
  const offset = ts - state.baseTs;
  const safeNote = String(note).replace(/[,\r\n]/g, ' ').slice(0, 120);
  state.eventBuffer.push(`${ts},${offset},${kind},${Math.round(durationMs)},${safeNote}\n`);
  if (state.eventBuffer.length >= 200) {
    flushPerf();
  }
}

function sampleMetrics(): void {
  if (!state) return;
  const app = getApp();
  if (!app) return;
  try {
    const ts = Date.now();
    const offset = ts - state.baseTs;
    const metrics = app.getAppMetrics();
    for (const m of metrics) {
      // Electron reports workingSetSize in KB
      const memMB = Math.round((m.memory?.workingSetSize || 0) / 1024);
      const cpuPct = Number((m.cpu?.percentCPUUsage ?? 0).toFixed(1));
      safeWrite(
        state.metricsPath,
        `${ts},${offset},${m.pid},${m.type || 'unknown'},${cpuPct},${memMB}\n`
      );
    }
  } catch {
    // Sampling must never throw into the app
  }
}

export function flushPerf(): void {
  if (!state) return;
  if (state.eventBuffer.length > 0) {
    safeWrite(state.eventsPath, state.eventBuffer.join(''));
    state.eventBuffer = [];
  }
  sampleMetrics();
}

export function isPerfEnabled(): boolean {
  return state !== null;
}
