// Aggregate all scenario runs into a self-contained HTML report + console summary.
// Usage: node scripts/perf/report.js
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const { RUNS_DIR, readCsv, p95, avg, aggregateMetrics } = require('./lib/common');

function machineSpecs() {
  const q = (cmd) => {
    try {
      return execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf-8' }).trim();
    } catch { return 'unknown'; }
  };
  return {
    model: q('(Get-CimInstance Win32_ComputerSystem).Model + " / " + (Get-CimInstance Win32_ComputerSystem).Manufacturer'),
    cpu: q('(Get-CimInstance Win32_Processor).Name'),
    ramGB: q('[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)'),
    gpu: q('(Get-CimInstance Win32_VideoController).Name'),
    os: q('(Get-CimInstance Win32_OperatingSystem).Caption + " " + (Get-CimInstance Win32_OperatingSystem).Version'),
    when: new Date().toISOString()
  };
}

function svgLine(title, seriesList, width = 900, height = 220, yLabel = '') {
  // seriesList: [{name, color, points: [[x, y], ...]}]
  let maxX = 1;
  let maxY = 1;
  for (const s of seriesList) {
    for (const [x, y] of s.points) {
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  maxY *= 1.15;
  const padL = 46;
  const padB = 26;
  const padT = 10;
  const padR = 10;
  const iw = width - padL - padR;
  const ih = height - padT - padB;
  const px = (x) => padL + (x / maxX) * iw;
  const py = (y) => padT + ih - (y / maxY) * ih;

  const polylines = seriesList.map((s) =>
    `<polyline fill="none" stroke="${s.color}" stroke-width="1.6" points="${s.points.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(' ')}"/>`
  ).join('\n');
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = py(f * maxY);
    return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#2a2f3a" stroke-width="1"/>` +
      `<text x="${padL - 6}" y="${y + 3}" fill="#8b93a3" font-size="10" text-anchor="end">${(f * maxY).toFixed(maxY > 100 ? 0 : 1)}</text>`;
  }).join('\n');
  const legend = seriesList.map((s, i) =>
    `<text x="${padL + i * 170}" y="14" fill="${s.color}" font-size="11">■ ${s.name}</text>`
  ).join('');
  const xAxis = [0, 0.5, 1].map((f) =>
    `<text x="${px(f * maxX)}" y="${height - 8}" fill="#8b93a3" font-size="10" text-anchor="middle">${(f * maxX / 60).toFixed(0)}m</text>`
  ).join('');
  return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#14161c;border-radius:8px">
<title>${title}</title>${legend}${grid}${polylines}${xAxis}</svg>`;
}

function scenarioSeries(runDir, maxPoints = 240) {
  const metrics = aggregateMetrics(runDir);
  if (!metrics.length) return null;
  const step = Math.max(1, Math.floor(metrics.length / maxPoints));
  const dec = metrics.filter((_, i) => i % step === 0 || i === metrics.length - 1);
  return {
    // memKB column actually holds MB (workingSetSize is KB, divided once at capture)
    cpu: dec.map((m) => [m.offsetMs / 60000, m.cpuPct]),
    ram: dec.map((m) => [m.offsetMs / 60000, m.memMB]),
    points: metrics.length
  };
}

const BUDGETS = [
  { id: 'cpu-idle', label: 'Idle avg CPU (all Blip procs)', limit: 3, unit: '%', hardLimit: 5, get: (s) => s.name === 'idle' ? s.machine.cpuAvgPct : null },
  { id: 'ram', label: 'Steady RAM', limit: 400, unit: 'MB', get: (s) => s.machine.ramAvgMB },
  { id: 'ram-growth', label: 'RAM growth rate', limit: 25, unit: 'MB/h', get: (s) => s.ramGrowthMBPerHour },
  { id: 'tick', label: 'Capture tick p95', limit: 50, unit: 'ms', get: (s) => s.p95s['tick-total'] },
  { id: 'ocr', label: 'OCR p95', limit: 1500, unit: 'ms', get: (s) => s.p95s['ocr'] },
  { id: 'dashboard', label: 'Dashboard first data', limit: 1000, unit: 'ms', get: (s) => s.p95s['dashboard-data-ready'] || s.p95s['dashboard-ready'] },
  { id: 'longtask', label: 'Renderer long tasks p95', limit: 100, unit: 'ms', get: (s) => s.p95s['longtask'] }
];

function budgetStatus(s) {
  const rows = [];
  for (const b of BUDGETS) {
    const v = b.get(s);
    if (v === null || v === undefined) continue;
    const fail = b.hardLimit ? v > b.hardLimit : v > b.limit;
    const warn = !fail && v > b.limit;
    rows.push({ ...b, value: v, status: fail ? 'FAIL' : warn ? 'WARN' : 'PASS' });
  }
  return rows;
}

function main() {
  const dirs = fs.readdirSync(RUNS_DIR).filter((d) => fs.existsSync(path.join(RUNS_DIR, d, 'scenario-summary.json')));
  const scenarios = dirs.map((d) => JSON.parse(fs.readFileSync(path.join(RUNS_DIR, d, 'scenario-summary.json'), 'utf-8')))
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));

  const specs = machineSpecs();
  fs.writeFileSync(path.join(__dirname, 'machine.json'), JSON.stringify(specs, null, 2));

  // Per-scenario extras: disk writes from db-persist events, event p95 details
  const extras = {};
  for (const d of dirs) {
    const events = readCsv(path.join(RUNS_DIR, d, 'events.csv'));
    const persists = events.filter((e) => e.kind === 'db-persist');
    const mb = persists.reduce((a, e) => a + Number(e.durationMs > 0 ? e.note.replace('MB', '') : 0), 0);
    const persistCount = persists.length;
    const persistSizes = persists.map((e) => Number(e.note.replace('MB', '')) || 0);
    const mins = (() => {
      const s = scenarios.find((x) => RUNS_DIR && x.name && path.join(RUNS_DIR, d).includes(x.name));
      return s ? s.durationMin : 1;
    })();
    extras[d] = {
      persistCount,
      persistTotalMB: Number(mb.toFixed(1)),
      persistProjectedMBPerDay: persistCount ? Number((persistCount / Math.max(1, mins)) * 1440 * avg(persistSizes)).toFixed(0) : 0
    };
  }

  const summaryRows = scenarios.map((s) => {
    const dir = dirs.find((d) => path.join(RUNS_DIR, d).includes(`${s.startedAt}`) || JSON.parse(fs.readFileSync(path.join(RUNS_DIR, d, 'scenario-summary.json'), 'utf-8')).name === s.name && JSON.parse(fs.readFileSync(path.join(RUNS_DIR, d, 'scenario-summary.json'), 'utf-8')).startedAt === s.startedAt);
    const ex = dir ? extras[dir] : null;
    return { ...s, extras: ex };
  });

  // ---- console summary ----
  console.log('\n=== PERF REPORT ===');
  console.log(`Machine: ${specs.model} | ${specs.cpu} | ${specs.ramGB}GB | ${specs.gpu}`);
  for (const s of summaryRows) {
    console.log(`\n[${s.name}] ${s.durationMin} min | cpu avg ${s.machine.cpuAvgPct}% max ${s.machine.cpuMaxPct}% | ram avg ${s.machine.ramAvgMB}MB max ${s.machine.ramMaxMB}MB | growth ${s.ramGrowthMBPerHour}MB/h`);
    console.log(`  p95: ${Object.entries(s.p95s).map(([k, v]) => `${k}=${v}ms`).join(' ')}`);
    if (s.extras) console.log(`  disk: ${s.extras.persistCount} persists, ${s.extras.persistTotalMB}MB total, projected ${s.extras.persistProjectedMBPerDay}MB/day`);
    for (const b of budgetStatus(s)) {
      console.log(`  ${b.status.padEnd(5)} ${b.label}: ${b.value}${b.unit} (limit ${b.limit}${b.unit})`);
    }
  }

  // ---- HTML ----
  const charts = summaryRows.map((s) => {
    const dir = dirs.find((d) => {
      const j = JSON.parse(fs.readFileSync(path.join(RUNS_DIR, d, 'scenario-summary.json'), 'utf-8'));
      return j.startedAt === s.startedAt;
    });
    if (!dir) return '';
    const series = scenarioSeries(path.join(RUNS_DIR, dir));
    if (!series) return `<h3>${s.name}</h3><p>no metrics</p>`;
    const cpu = svgLine(`${s.name} — machine CPU %`, [{ name: 'cpu%', color: '#f4a261', points: series.cpu }]);
    const ram = svgLine(`${s.name} — RAM MB`, [{ name: 'ram MB', color: '#7db8f0', points: series.ram }]);
    return `<h3>${s.name} (${s.durationMin} min)</h3>${cpu}${ram}`;
  }).join('\n');

  const budgetTable = summaryRows.map((s) => `
    <tr><td rowspan="${Math.max(1, budgetStatus(s).length)}" class="sc">${s.name}</td>
    ${budgetStatus(s).map((b, i) => (i === 0 ? '' : '<tr>') + `
      <td>${b.label}</td><td class="${b.status.toLowerCase()}">${b.value}${b.unit}</td><td>${b.limit}${b.unit}</td><td class="${b.status.toLowerCase()}">${b.status}</td></tr>`).join('')}
  `).join('\n');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Blip perf report</title>
<style>
body{background:#0d0f14;color:#dbe2ee;font-family:Segoe UI,system-ui,sans-serif;margin:24px;max-width:1000px}
h1{font-size:20px}h2{font-size:16px;margin-top:28px}h3{font-size:14px;margin:18px 0 6px}
table{border-collapse:collapse;width:100%;font-size:12px}
td,th{border:1px solid #2a2f3a;padding:5px 9px;text-align:left}
th{background:#1a1e26}
.pass{color:#6fcf97}.fail{color:#ff6b6b}.warn{color:#f4d35e}
.sc{font-weight:600;vertical-align:top}
.specs{color:#8b93a3;font-size:12px}
</style></head><body>
<h1>Blip performance report</h1>
<div class="specs">${specs.model} · ${specs.cpu} · ${specs.ramGB} GB RAM · ${specs.gpu}<br>${specs.os} · generated ${specs.when}</div>
<h2>Scenarios</h2>${charts}
<h2>Budgets</h2>
<table><tr><th>Scenario</th><th>Metric</th><th>Value</th><th>Limit</th><th>Status</th></tr>${budgetTable}</table>
</body></html>`;

  const out = path.join(RUNS_DIR, 'report.html');
  fs.writeFileSync(out, html);
  console.log(`\nHTML report: ${out}`);
}

main();
