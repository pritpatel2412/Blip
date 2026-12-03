// Launch a perf scenario against the dev build with an isolated profile.
// Usage: node scripts/perf/run-scenario.js <idle|busy|dashboard|offline|fullscreen|soak> [--minutes N] [--days 30] [--hours 10]
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const {
  ROOT,
  ensureRunDir,
  launchApp,
  waitForExit,
  killTree,
  readCsv,
  p95,
  avg,
  aggregateMetrics,
  logicalProcessors
} = require('./lib/common');

const name = process.argv[2];
if (!name) {
  console.error('usage: node scripts/perf/run-scenario.js <idle|busy|dashboard|offline|fullscreen|soak> [--minutes N] [--days N] [--hours N]');
  process.exit(2);
}
const arg = (flag, dflt) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? Number(process.argv[i + 1]) : dflt;
};
const minutes = arg('--minutes', 8);
const hours = arg('--hours', 10);
const seedDays = arg('--days', 30);

(async () => {
  const runDir = ensureRunDir(name);
  console.log(`[scenario] ${name} -> ${runDir}`);

  // Optional: seed data into the isolated profile (dashboard scenario)
  if (name === 'dashboard') {
    const { execFileSync } = require('child_process');
    console.log(`[scenario] seeding ${seedDays} days of data...`);
    execFileSync(process.execPath, [
      path.join(__dirname, 'seed-data.js'),
      path.join(runDir, 'userData'),
      String(seedDays)
    ], { stdio: 'inherit' });
  }

  const env = {};
  if (name === 'busy' || name === 'fullscreen') env.BLIP_PERF_FAKE_ACTIVITY = '1';
  if (name === 'dashboard') env.BLIP_PERF_OPEN_DASHBOARD = '1';
  if (name === 'offline') {
    env.BLIP_PERF_FAKE_ACTIVITY = '1';
    // No API keys in a fresh profile -> offline LLM paths (NullProvider/templates)
  }
  if (name === 'soak') {
    env.BLIP_PERF_FAKE_ACTIVITY = '1';
  }

  const autoQuitMin = name === 'soak' ? Math.round(hours * 60) : minutes;
  const { proc, userData } = await launchApp({ runDir, env, autoQuitMin });

  // Machine-relative CPU sampling across ALL processes named electron/Blip
  const cpus = [];
  const rams = [];
  const lcpus = logicalProcessors();
  const sample = () => {
    try {
      const out = require('child_process').execFileSync('powershell', [
        '-NoProfile', '-Command',
        `$t0=(Get-Date); $c0=((Get-Process electron -ErrorAction SilentlyContinue | ForEach-Object { $_.TotalProcessorTime.TotalMilliseconds } | Measure-Object -Sum).Sum); $m0=((Get-Process electron -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum); Start-Sleep -Milliseconds 2000; $t1=(Get-Date); $c1=((Get-Process electron -ErrorAction SilentlyContinue | ForEach-Object { $_.TotalProcessorTime.TotalMilliseconds } | Measure-Object -Sum).Sum); $m1=((Get-Process electron -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum); Write-Output ("$([math]::Round((($c1-$c0)/(($t1-$t0).TotalMilliseconds*${lcpus}))*100,2)) $([math]::Round($m1/1MB,1))")`
      ], { encoding: 'utf-8' });
      const [cpu, ram] = out.trim().split(/\s+/).map(Number);
      if (Number.isFinite(cpu) && Number.isFinite(ram)) {
        cpus.push(cpu);
        rams.push(ram);
        process.stdout.write(`\r[scenario] t+${Math.round((Date.now() - startTs) / 1000)}s machine-cpu=${cpu}% ram=${ram}MB (${name})   `);
      }
    } catch {}
  };
  const startTs = Date.now();
  const sampler = setInterval(sample, 15_000);
  sample();

  const exitedCleanly = await waitForExit(proc, (autoQuitMin + 5) * 60_000);
  clearInterval(sampler);
  if (!exitedCleanly) {
    killTree(proc);
    console.log('\n[scenario] app did not exit in time — killed');
  } else {
    console.log('\n[scenario] app exited');
  }

  // Summaries from app-side metrics + events
  const metrics = aggregateMetrics(runDir);
  const events = readCsv(path.join(runDir, 'events.csv'));

  const kindMs = {};
  for (const e of events) {
    (kindMs[e.kind] = kindMs[e.kind] || []).push(Number(e.durationMs));
  }
  const p95s = {};
  for (const [k, v] of Object.entries(kindMs)) {
    p95s[k] = Math.round(p95(v));
  }

  const summary = {
    name,
    startedAt: new Date(startTs).toISOString(),
    durationMin: Math.round((Date.now() - startTs) / 60000),
    machine: {
      cpuAvgPct: Number(avg(cpus).toFixed(2)),
      cpuMaxPct: Number(Math.max(...cpus, 0).toFixed(2)),
      ramAvgMB: Number(avg(rams).toFixed(1)),
      ramMaxMB: Number(Math.max(...rams, 0).toFixed(1)),
      samples: cpus.length
    },
    appMetricsSamples: metrics.length,
    p95s,
    eventCounts: Object.fromEntries(Object.entries(kindMs).map(([k, v]) => [k, v.length]))
  };

  // RAM growth slope (MB/hour) via linear regression on machine samples
  if (rams.length >= 4) {
    const n = rams.length;
    const xs = rams.map((_, i) => i);
    const xm = avg(xs);
    const ym = avg(rams);
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - xm) * (rams[i] - ym);
      den += (xs[i] - xm) ** 2;
    }
    const slopePerSample = den ? num / den : 0;
    summary.ramGrowthMBPerHour = Number(((slopePerSample * (3600 / 15))).toFixed(2));
  }

  fs.writeFileSync(path.join(runDir, 'scenario-summary.json'), JSON.stringify(summary, null, 2));
  console.log(`\n[scenario] summary: ${JSON.stringify(summary, null, 2)}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
