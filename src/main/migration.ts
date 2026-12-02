import fs from 'fs';
import path from 'path';

export interface MigrationResult {
  status: 'migrated' | 'skipped' | 'failed';
  reason: string;
  legacyDir: string;
  targetDir: string;
  copiedFiles: string[];
}

const warnedLegacyEnvVars = new Set<string>();

/**
 * Reads `BLIP_<suffix>` first; falls back to deprecated `PET_<suffix>` for one release with a one-time warning.
 */
export function readProductEnv(
  suffix: string,
  warnFn: (msg: string) => void = (msg) => console.warn(msg)
): string | undefined {
  const newKey = `BLIP_${suffix}`;
  const oldKey = `PET_${suffix}`;
  if (process.env[newKey] !== undefined) {
    return process.env[newKey];
  }
  if (process.env[oldKey] !== undefined) {
    if (!warnedLegacyEnvVars.has(oldKey)) {
      warnedLegacyEnvVars.add(oldKey);
      warnFn(`[Deprecation] Env var ${oldKey} is deprecated; please switch to ${newKey}.`);
    }
    return process.env[oldKey];
  }
  return undefined;
}

export function resetEnvDeprecationWarningsForTest(): void {
  warnedLegacyEnvVars.clear();
}

function copyAndVerifyFile(src: string, dest: string): void {
  const srcStat = fs.statSync(src);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  const destStat = fs.statSync(dest);
  if (destStat.size !== srcStat.size) {
    throw new Error(`Verification failed copying ${src} -> ${dest} (${destStat.size} !== ${srcStat.size} bytes)`);
  }
}

/**
 * One-time safe copy from legacy `%APPDATA%/pet-desktop` to `%APPDATA%/blip`.
 * Keeps the legacy directory untouched as a backup.
 */
export function migrateLegacyUserData(newUserDataDir: string, legacyUserDataDir?: string): MigrationResult {
  const legacyDir = legacyUserDataDir || path.join(path.dirname(newUserDataDir), 'pet-desktop');
  const normNew = path.resolve(newUserDataDir).toLowerCase();
  const normLegacy = path.resolve(legacyDir).toLowerCase();

  if (normNew === normLegacy) {
    return { status: 'skipped', reason: 'same-directory', legacyDir, targetDir: newUserDataDir, copiedFiles: [] };
  }

  const markerPath = path.join(newUserDataDir, '.migration-v1-done');
  const newDbPath = path.join(newUserDataDir, 'blip.db');

  if (fs.existsSync(markerPath)) {
    return { status: 'skipped', reason: 'already-migrated', legacyDir, targetDir: newUserDataDir, copiedFiles: [] };
  }
  if (fs.existsSync(newDbPath)) {
    return { status: 'skipped', reason: 'target-db-exists', legacyDir, targetDir: newUserDataDir, copiedFiles: [] };
  }
  if (!fs.existsSync(legacyDir)) {
    return { status: 'skipped', reason: 'no-legacy-data', legacyDir, targetDir: newUserDataDir, copiedFiles: [] };
  }

  const copiedFiles: string[] = [];
  try {
    fs.mkdirSync(newUserDataDir, { recursive: true });

    const fileMap: Array<{ from: string; to: string }> = [
      { from: 'pet.db', to: 'blip.db' },
      { from: 'pet.db-wal', to: 'blip.db-wal' },
      { from: 'pet.db-shm', to: 'blip.db-shm' },
      { from: 'rules.json', to: 'rules.json' },
      // Preserve Chromium OSCrypt key so Electron safeStorage keeps decrypting saved API keys
      { from: 'Local State', to: 'Local State' }
    ];

    for (const item of fileMap) {
      const src = path.join(legacyDir, item.from);
      const dest = path.join(newUserDataDir, item.to);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        copyAndVerifyFile(src, dest);
        copiedFiles.push(item.to);
      }
    }

    // Preserve previous log files without colliding with new log file names
    const legacyLogsDir = path.join(legacyDir, 'logs');
    if (fs.existsSync(legacyLogsDir)) {
      for (const entry of fs.readdirSync(legacyLogsDir)) {
        const srcLog = path.join(legacyLogsDir, entry);
        if (fs.statSync(srcLog).isFile()) {
          const destLogName = entry.startsWith('pet-app') ? `${entry}.legacy-backup` : entry;
          const destLog = path.join(newUserDataDir, 'logs', destLogName);
          if (!fs.existsSync(destLog)) {
            copyAndVerifyFile(srcLog, destLog);
            copiedFiles.push(path.join('logs', destLogName));
          }
        }
      }
    }

    fs.writeFileSync(
      markerPath,
      JSON.stringify(
        {
          version: 1,
          migratedAt: new Date().toISOString(),
          sourceDir: legacyDir,
          copiedFiles
        },
        null,
        2
      ),
      'utf-8'
    );

    return {
      status: 'migrated',
      reason: 'ok',
      legacyDir,
      targetDir: newUserDataDir,
      copiedFiles
    };
  } catch (err: any) {
    return {
      status: 'failed',
      reason: String(err?.message || err),
      legacyDir,
      targetDir: newUserDataDir,
      copiedFiles
    };
  }
}

export function cleanupLegacyLoginItems(appLike: { setLoginItemSettings: (opts: any) => void }): void {
  for (const legacyName of ['PET', 'pet-desktop']) {
    try {
      appLike.setLoginItemSettings({ openAtLogin: false, name: legacyName });
    } catch {
      // Ignore if no legacy entry existed or platform rejects option
    }
  }
}

export function getAppVersionSafe(electronVersion: string, appPath: string): string {
  if (electronVersion && electronVersion !== process.versions.electron) {
    return electronVersion;
  }
  for (const base of [appPath, path.resolve(__dirname, '../..')]) {
    try {
      const pkgPath = path.join(base, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        if (parsed?.name === 'blip' && parsed?.version) return String(parsed.version);
      }
    } catch {
      // Try next candidate
    }
  }
  return electronVersion || '1.0.0';
}
