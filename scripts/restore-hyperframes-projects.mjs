// Restore HyperFrames composition projects from the local history blob cache.
// Each project dir has .hyperframes/video-state.json mapping relative file
// paths -> blob files in %LOCALAPPDATA%-ish .cache/hyperframes/history/...
import { existsSync, mkdirSync, copyFileSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import os from 'node:os';

const BASE = 'D:/Pet/brag-output';
const dirs = ['composition', 'composition-teaser', 'composition-vertical', 'composition-gif'];

for (const d of dirs) {
  const projDir = join(BASE, d);
  const statePath = join(projDir, '.hyperframes', 'video-state.json');
  if (!existsSync(statePath)) {
    console.log(`[${d}] no video-state.json, skipping`);
    continue;
  }
  const state = JSON.parse(readFileSync(statePath, 'utf-8'));
  const files = state.files || {};
  let restored = 0;
  let missing = 0;
  for (const [rel, info] of Object.entries(files)) {
    const dest = join(projDir, rel);
    const blob = info?.content;
    if (!blob || !existsSync(blob)) {
      missing++;
      console.log(`[${d}] MISSING blob for ${rel}`);
      continue;
    }
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(blob, dest);
    restored++;
  }
  console.log(`[${d}] restored ${restored} files, ${missing} missing`);
}
console.log('done');
