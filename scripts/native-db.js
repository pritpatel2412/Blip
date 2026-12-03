// Manages the better-sqlite3 native binary across Node/Electron ABIs.
//
//   node scripts/native-db.js electron  -> compile better-sqlite3 for the local
//                                          Electron (used by `npm run rebuild`,
//                                          invoked by `npm run dist` before packaging)
//   node scripts/native-db.js node      -> remove the Electron-ABI build so plain
//                                          Node falls back to the shipped prebuild
//                                          (used by `npm run rebuild:node` for tests)
//
// Why: better-sqlite3 v13's binding.gyp SKIPS compilation when a prebuild exists
// (`force_build==1 or prebuild_exists==0`), so electron-rebuild/electron-builder
// report success while producing nothing. We force the build with --force_build=1
// and stamp an abi.txt marker; the app's DB layer only loads the binary when the
// marker matches the current runtime (loading a wrong-ABI .node hard-crashes
// Electron, so this must be airtight).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const modDir = path.join(root, 'node_modules', 'better-sqlite3');
const releaseDir = path.join(modDir, 'build', 'Release');
const binaryPath = path.join(releaseDir, 'better_sqlite3.node');
const markerPath = path.join(releaseDir, 'abi.txt');
const nodeGypJs = path.join(root, 'node_modules', 'node-gyp', 'bin', 'node-gyp.js');

const mode = process.argv[2] || 'electron';

if (mode === 'node') {
  // Restore the plain-Node state: prebuilds/win32-x64.node becomes the loader target.
  for (const p of [markerPath, binaryPath]) {
    try {
      fs.rmSync(p, { force: true });
    } catch {}
  }
  console.log('[native-db] Electron-ABI build removed; plain Node will use the shipped prebuild.');
  process.exit(0);
}

if (mode !== 'electron') {
  console.error('[native-db] Usage: node scripts/native-db.js electron|node');
  process.exit(2);
}

const electronPkg = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf-8'));
const electronVersion = electronPkg.version;
console.log(`[native-db] Building better-sqlite3 for Electron ${electronVersion} (forced source build)...`);

execFileSync(
  process.execPath,
  [
    nodeGypJs,
    'rebuild',
    '--force_build=1',
    `--target=${electronVersion}`,
    '--arch=x64',
    '--dist-url=https://electronjs.org/headers'
  ],
  { cwd: modDir, stdio: 'inherit' }
);

if (!fs.existsSync(binaryPath)) {
  console.error('[native-db] FAILED: better_sqlite3.node was not produced. Check the node-gyp output above.');
  process.exit(1);
}

fs.writeFileSync(markerPath, `electron-${electronVersion}\n`);
console.log(`[native-db] OK: ${binaryPath} (marker: electron-${electronVersion})`);
