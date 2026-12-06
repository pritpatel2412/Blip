// Main-process CPU profile via CDP (--inspect + Profiler domain).
// Usage: node scripts/perf/profile-cpu.js [seconds=60] [--busy]
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const { ROOT, ELECTRON, ensureRunDir } = require('./lib/common');

const seconds = Number(process.argv[2] || 60);
const busy = process.argv.includes('--busy');

(async () => {
  const runDir = ensureRunDir('cpuprof');
  const userData = path.join(runDir, 'userData');
  fs.mkdirSync(userData, { recursive: true });
  const env = {
    ...process.env,
    BLIP_USER_DATA_DIR: userData,
    BLIP_PERF_DIR: runDir,
    BLIP_PERF_AUTO_QUIT_MIN: String(Math.ceil((seconds + 60) / 60)),
    ...(busy ? { BLIP_PERF_FAKE_ACTIVITY: '1' } : {})
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const proc = spawn(ELECTRON, [`--inspect=9230`, ROOT], { env, stdio: 'ignore', windowsHide: true });

  // Wait for CDP target
  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const res = await fetch('http://127.0.0.1:9230/json');
      const list = await res.json();
      target = list.find((t) => t.type === 'node');
    } catch {}
  }
  if (!target) {
    console.error('CDP target not found');
    try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    process.exit(1);
  }

  console.log(`Connected to main process (${target.title}), profiling ${seconds}s...`);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  };
  await new Promise((r) => { ws.onopen = r; });

  await send('Profiler.enable');
  await send('Profiler.setSamplingInterval', { interval: 1000 });
  await send('Profiler.start');
  await new Promise((r) => setTimeout(r, seconds * 1000));
  const { profile } = await send('Profiler.stop');

  const file = path.join(runDir, 'main.cpuprofile');
  fs.writeFileSync(file, JSON.stringify(profile));

  // Aggregate: count samples per function across the whole tree
  const byFunc = new Map();
  const visit = (node, depth) => {
    if (depth > 60) return;
    const f = node.callFrame;
    const key = `${f.functionName || '(anonymous)'} @ ${f.url.split(/[\\/]/).pop()}:${f.lineNumber}`;
    const cur = byFunc.get(key) || { samples: 0 };
    cur.samples += node.hitCount || 0;
    byFunc.set(key, cur);
    for (const c of node.children || []) visit(c, depth + 1);
  };
  const roots = new Map();
  const byId = new Map((profile.nodes || []).map((n) => [n.id, { ...n, children: [] }]));
  for (const n of byId.values()) {
    if (n.parent !== undefined && byId.has(n.parent)) byId.get(n.parent).children.push(n);
    else roots.set(n.id, n);
  }
  for (const root of roots.values()) visit(root, 0);

  const top = [...byFunc.entries()].sort((a, b) => b[1].samples - a[1].samples).slice(0, 25);
  console.log(`\nTop functions by sampled time (${profile.endTime - profile.startTime}µs window):`);
  for (const [name, s] of top) {
    const ms = ((s.samples * 1) / 1000).toFixed(1);
    console.log(`  ${String(ms).padStart(7)}ms  ${name}`);
  }
  console.log(`\nProfile saved: ${file}`);

  try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
