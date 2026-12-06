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

  // Machine-relative CPU & RAM sampling scoped strictly to the launched Blip PID tree
  const cpus = [];
  const rams = [];
  const lcpus = logicalProcessors();
  const sampleScript = `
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
  const sample = () => {
    try {
      const out = require('child_process').execFileSync('powershell', [
        '-NoProfile', '-Command', sampleScript
      ], { encoding: 'utf-8' });
      const [cpu, ram] = out.trim().split(/\s+/).map(Number);
      if (Number.isFinite(cpu) && Number.isFinite(ram) && ram > 0) {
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

  // RAM growth slope (MB/hour) via linear regression on steady-state samples (after ~45s warmup)
  const steadyRams = rams.length >= 7 ? rams.slice(3) : rams;
  if (steadyRams.length >= 4) {
    const n = steadyRams.length;
    const xs = steadyRams.map((_, i) => i);
    const xm = avg(xs);
    const ym = avg(steadyRams);
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - xm) * (steadyRams[i] - ym);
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
