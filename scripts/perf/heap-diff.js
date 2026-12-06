// Heap growth probe: two HeapProfiler snapshots N minutes apart via CDP,
// diff object counts by class. Usage: node scripts/perf/heap-diff.js [minutes=3] [--busy]
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const { ROOT, ELECTRON, ensureRunDir } = require('./lib/common');

const minutes = Number(process.argv[2] || 3);
const busy = process.argv.includes('--busy');

async function takeSnapshot(ws, send, label, runDir) {
  console.log(`  taking snapshot (${label})...`);
  await send('HeapProfiler.enable');
  const chunks = [];
  // Chunk events arrive BEFORE the command response that signals completion,
  // so the shared router already appended them by the time send() resolves.
  const chunkMarker = { chunks };
  activeSnapshotChunks = chunks;
  await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  activeSnapshotChunks = null;
  const file = path.join(runDir, `heap-${label}.heapsnapshot`);
  fs.writeFileSync(file, chunks.join(''));
  console.log(`  saved ${file} (${(fs.statSync(file).size / 1024 / 1024).toFixed(1)} MB)`);
  void chunkMarker;
  return file;
}

function classCounts(file) {
  const raw = fs.readFileSync(file, 'utf-8');
  const snap = JSON.parse(raw);
  const strings = snap.strings;
  const nodes = snap.nodes;
  const counts = new Map();
  // nodes: [type, nameIdx, id, self_size, edge_count, trace_node_id, ...] per node
  const STRIDE = snap.snapshot.meta.node_fields.length;
  const NAME_IDX = snap.snapshot.meta.node_fields.indexOf('name');
  const TYPE_IDX = snap.snapshot.meta.node_fields.indexOf('type');
  const nodeCount = snap.snapshot.node_count;
  for (let i = 0; i < nodeCount; i++) {
    const off = i * STRIDE;
    const type = snap.snapshot.meta.node_types[TYPE_IDX][nodes[off + TYPE_IDX]];
    if (type !== 'object' && type !== 'closure' && type !== 'array') continue;
    const name = strings[nodes[off + NAME_IDX]];
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return counts;
}

(async () => {
  const runDir = ensureRunDir('heapdiff');
  const userData = path.join(runDir, 'userData');
  fs.mkdirSync(userData, { recursive: true });
  const env = {
    ...process.env,
    BLIP_USER_DATA_DIR: userData,
    BLIP_PERF_DIR: runDir,
    BLIP_PERF_AUTO_QUIT_MIN: String(minutes + 3),
    ...(busy ? { BLIP_PERF_FAKE_ACTIVITY: '1' } : {})
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const proc = spawn(ELECTRON, [`--inspect=9231`, ROOT], { env, stdio: 'ignore', windowsHide: true });

  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const res = await fetch('http://127.0.0.1:9231/json');
      const list = await res.json();
      target = list.find((t) => t.type === 'node');
    } catch {}
  }
  if (!target) {
    console.error('CDP target not found');
    try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    process.exit(1);
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pendingIds = new Set();
  const pendingResolvers = new Map();
  let activeSnapshotChunks = null;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pendingIds.add(msgId);
    pendingResolvers.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'HeapProfiler.addHeapSnapshotChunk') {
      if (activeSnapshotChunks) activeSnapshotChunks.push(msg.params.chunk);
      return;
    }
    if (msg.id && pendingIds.has(msg.id)) {
      pendingIds.delete(msg.id);
      const { resolve, reject } = pendingResolvers.get(msg.id);
      pendingResolvers.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  };
  await new Promise((r) => { ws.onopen = r; });

  const f1 = await takeSnapshot(ws, send, 't0', runDir);
  console.log(`waiting ${minutes} min for growth...`);
  await new Promise((r) => setTimeout(r, minutes * 60000));
  const f2 = await takeSnapshot(ws, send, 't1', runDir);

  console.log('\nparsing snapshots...');
  const c1 = classCounts(f1);
  const c2 = classCounts(f2);
  const growth = [];
  for (const [name, n2] of c2) {
    const n1 = c1.get(name) || 0;
    if (n2 > n1) growth.push([name, n1, n2, n2 - n1]);
  }
  growth.sort((a, b) => b[3] - a[3]);
  console.log(`\nTop object-count growth over ${minutes} min:`);
  for (const [name, n1, n2, d] of growth.slice(0, 20)) {
    console.log(`  +${String(d).padStart(6)}  ${name} (${n1} -> ${n2})`);
  }

  try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
