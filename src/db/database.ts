import fs from 'fs';
import path from 'path';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import { logger } from '../main/logger';
import { perfEvent, isPerfEnabled } from '../main/perf/perfInstrument';

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface IDatabase {
  exec(sql: string): void;
  prepare<T = Record<string, any>>(sql: string): {
    run(...params: any[]): RunResult;
    get(...params: any[]): T | undefined;
    all(...params: any[]): T[];
  };
  flush(): Promise<void>;
  close(): void;
  /** Monotonic counter bumped on every mutation — cheap invalidation for read caches. */
  getRevision(): number;
}

function getNativeBlockMarkerPath(targetDbPath: string): string {
  return path.join(path.dirname(targetDbPath), 'native-db-blocked.json');
}

function getBinarySignature(pkgDir: string): { binaryPath: string; size: number; mtimeMs: number; runtime: string } | null {
  try {
    const candidates = [
      path.join(pkgDir, 'build', 'Release', 'better_sqlite3.node'),
      path.join(pkgDir, 'prebuilds', `${process.platform}-${process.arch}`, 'node.napi.node')
    ];
    for (const c of candidates) {
      const resolved = c.replace('app.asar', 'app.asar.unpacked');
      const target = fs.existsSync(resolved) ? resolved : fs.existsSync(c) ? c : null;
      if (target) {
        const st = fs.statSync(target);
        return {
          binaryPath: target,
          size: st.size,
          mtimeMs: Math.trunc(st.mtimeMs),
          runtime: process.versions.electron || process.version
        };
      }
    }
  } catch {
    // Ignore stat error
  }
  return null;
}

function isNativeDbKnownBlocked(targetDbPath: string, isMemory: boolean): boolean {
  if (isMemory) return false;
  try {
    const markerFile = getNativeBlockMarkerPath(targetDbPath);
    if (!fs.existsSync(markerFile)) return false;
    const saved = JSON.parse(fs.readFileSync(markerFile, 'utf-8'));
    const pkgDir = path.dirname(require.resolve('better-sqlite3/package.json'));
    const sig = getBinarySignature(pkgDir);
    if (!sig) return false;
    return (
      saved?.binaryPath === sig.binaryPath &&
      saved?.size === sig.size &&
      saved?.mtimeMs === sig.mtimeMs &&
      saved?.runtime === sig.runtime
    );
  } catch {
    return false;
  }
}

function markNativeDbBlocked(targetDbPath: string, isMemory: boolean): void {
  if (isMemory) return;
  try {
    const pkgDir = path.dirname(require.resolve('better-sqlite3/package.json'));
    const sig = getBinarySignature(pkgDir);
    if (!sig) return;
    const markerFile = getNativeBlockMarkerPath(targetDbPath);
    fs.mkdirSync(path.dirname(markerFile), { recursive: true });
    fs.writeFileSync(markerFile, JSON.stringify(sig), 'utf-8');
  } catch {
    // Non-critical optimization cache
  }
}

function requireBetterSqlite3(): any | null {
  const isElectron = Boolean(process.versions.electron);
  try {
    // Loading a context-aware .node built for the wrong ABI can HARD-CRASH the
    // process (no JS exception), so verify the binary matches the current
    // runtime BEFORE requiring. The rebuild script stamps abi.txt next to the
    // Electron-ABI build (see scripts/native-db.js).
    let markerPath: string | null = null;
    try {
      const pkgDir = path.dirname(require.resolve('better-sqlite3/package.json'));
      markerPath = path.join(pkgDir, 'build', 'Release', 'abi.txt');
      const unpacked = markerPath.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(unpacked)) markerPath = unpacked;
    } catch {
      markerPath = null;
    }

    if (isElectron) {
      // Only load the native build if it was compiled for exactly this Electron.
      const expected = `electron-${process.versions.electron}`;
      const marker = markerPath && fs.existsSync(markerPath) ? fs.readFileSync(markerPath, 'utf-8').trim() : '';
      if (marker !== expected) {
        logger.warn('[DB] No Electron-ABI better-sqlite3 build found (marker mismatch); using sql.js engine.');
        return null;
      }
      return require('better-sqlite3');
    }

    // Plain Node (dev/tests): use the native build only when there is no
    // Electron-ABI binary that could conflict; otherwise the shipped Node-ABI
    // prebuild is loaded by better-sqlite3 itself.
    if (markerPath && fs.existsSync(markerPath)) {
      logger.warn('[DB] Electron-ABI build present; using sql.js engine under plain Node (run `npm run rebuild:node` to restore native).');
      return null;
    }
    return require('better-sqlite3');
  } catch (err) {
    logger.debug('[DB] better-sqlite3 unavailable, falling back to sql.js:', err);
    return null;
  }
}

class BetterSqliteEngine implements IDatabase {
  private db: any;
  private revision: number = 0;
  private stmtCache = new Map<string, any>();
  private readonly maxStmtCache = 64;

  constructor(db: any) {
    this.db = db;
  }

  private bump() {
    this.revision++;
  }

  exec(sql: string): void {
    this.db.exec(sql);
    this.bump();
  }

  private getStmt(sql: string): any {
    let stmt = this.stmtCache.get(sql);
    if (!stmt) {
      stmt = this.db.prepare(sql);
      if (this.stmtCache.size >= this.maxStmtCache) {
        const oldest = this.stmtCache.keys().next().value;
        if (oldest !== undefined) this.stmtCache.delete(oldest);
      }
      this.stmtCache.set(sql, stmt);
    }
    return stmt;
  }

  prepare<T = Record<string, any>>(sql: string) {
    const stmt = this.getStmt(sql);
    const self = this;
    return {
      run(...params: any[]): RunResult {
        const info = stmt.run(...params);
        const changes = Number(info.changes) || 0;
        if (changes > 0) self.bump();
        return {
          changes,
          lastInsertRowid: Number(info.lastInsertRowid) || 0
        };
      },
      get(...params: any[]): T | undefined {
        return stmt.get(...params) as T | undefined;
      },
      all(...params: any[]): T[] {
        return stmt.all(...params) as T[];
      }
    };
  }

  async flush(): Promise<void> {
    // WAL mode already commits every statement to disk; nothing to export.
  }

  close(): void {
    this.stmtCache.clear();
    try {
      this.db.close();
    } catch (err) {
      logger.debug('[DB] better-sqlite3 close notice:', err);
    }
  }

  getRevision(): number {
    return this.revision;
  }
}

const PERSIST_INTERVAL_MS = 45 * 1000; // Debounce full-DB exports to every 45s (45x less write amplification)

class SqlJsDatabaseEngine implements IDatabase {
  private db: SqlJsDatabase;
  private filePath?: string;
  private dirty: boolean = false;
  private mutationVersion: number = 0;
  private persistedVersion: number = 0;
  private writeSeq: number = 0;
  private saveTimer?: NodeJS.Timeout;
  private inFlightWrite: Promise<void> | null = null;
  private closed: boolean = false;
  private stmtCache = new Map<string, ReturnType<SqlJsDatabase['prepare']>>();
  private readonly maxStmtCache = 64;
  private lastRowIdStmt: ReturnType<SqlJsDatabase['prepare']> | null = null;

  constructor(db: SqlJsDatabase, filePath?: string) {
    this.db = db;
    this.filePath = filePath;
  }

  private getStmt(sql: string): ReturnType<SqlJsDatabase['prepare']> {
    let stmt = this.stmtCache.get(sql);
    if (stmt) return stmt;
    stmt = this.db.prepare(sql);
    if (this.stmtCache.size >= this.maxStmtCache) {
      const oldestKey = this.stmtCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldStmt = this.stmtCache.get(oldestKey);
        this.stmtCache.delete(oldestKey);
        try {
          oldStmt?.free();
        } catch {}
      }
    }
    this.stmtCache.set(sql, stmt);
    return stmt;
  }

  private readLastInsertRowId(): number {
    if (!this.lastRowIdStmt) {
      this.lastRowIdStmt = this.db.prepare('SELECT last_insert_rowid()');
    }
    try {
      this.lastRowIdStmt.reset();
      if (this.lastRowIdStmt.step()) {
        return Number(this.lastRowIdStmt.get()[0] || 0);
      }
      return 0;
    } finally {
      this.lastRowIdStmt.reset();
    }
  }

  private scheduleSave() {
    if (this.closed) return;
    this.dirty = true;
    this.mutationVersion++;
    if (!this.filePath || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      void this.persistAsync();
    }, PERSIST_INTERVAL_MS);
    if (this.saveTimer.unref) this.saveTimer.unref();
  }

  public async persistAsync(): Promise<void> {
    if (this.closed || !this.filePath) return;
    if (this.inFlightWrite) {
      await this.inFlightWrite;
      if (this.closed || !this.filePath) return;
    }
    if (!this.dirty && this.persistedVersion >= this.mutationVersion) return;

    const runWrite = async () => {
      let tmpPath: string | null = null;
      try {
        const targetVersion = this.mutationVersion;
        const persistStart = isPerfEnabled() ? Date.now() : 0;
        const data = this.db.export();
        const buffer = Buffer.from(data);

        if (this.closed || !this.filePath) return;
        const dir = path.dirname(this.filePath);
        await fs.promises.mkdir(dir, { recursive: true });
        if (this.closed) return;

        tmpPath = `${this.filePath}.${process.pid}.${++this.writeSeq}.tmp`;
        await fs.promises.writeFile(tmpPath, buffer);
        if (this.closed) {
          await fs.promises.unlink(tmpPath).catch(() => {});
          return;
        }
        fs.renameSync(tmpPath, this.filePath);
        tmpPath = null;

        if (isPerfEnabled()) {
          perfEvent('db-persist', Date.now() - persistStart, `${(buffer.length / 1024 / 1024).toFixed(2)}MB`);
        }

        this.persistedVersion = Math.max(this.persistedVersion, targetVersion);
        if (this.persistedVersion >= this.mutationVersion) {
          this.dirty = false;
        }
      } catch (err) {
        if (tmpPath) {
          await fs.promises.unlink(tmpPath).catch(() => {});
        }
        if (!this.closed) {
          this.dirty = true;
          logger.warn('[DB] Async database persistence failed:', err);
        }
      } finally {
        this.inFlightWrite = null;
        if (
          !this.closed &&
          (this.dirty || this.persistedVersion < this.mutationVersion) &&
          this.filePath &&
          !this.saveTimer
        ) {
          this.scheduleSave();
        }
      }
    };

    this.inFlightWrite = runWrite();
    await this.inFlightWrite;
  }

  private persistSync(force: boolean = false): void {
    if (!this.filePath) return;
    if (!force && !this.dirty && this.persistedVersion >= this.mutationVersion) return;
    const tmpPath = `${this.filePath}.sync.${process.pid}.${++this.writeSeq}.tmp`;
    try {
      const targetVersion = this.mutationVersion;
      const data = this.db.export();
      const buffer = Buffer.from(data);
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(tmpPath, buffer);
      fs.renameSync(tmpPath, this.filePath);
      this.persistedVersion = Math.max(this.persistedVersion, targetVersion);
      if (this.persistedVersion >= this.mutationVersion) {
        this.dirty = false;
      }
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Best-effort cleanup
      }
      logger.error('[DB] Sync database persistence failed on close:', err);
    }
  }

  public async flush(): Promise<void> {
    if (this.closed || !this.filePath) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    this.dirty = true;
    while (!this.closed && this.filePath && (this.inFlightWrite || this.dirty || this.persistedVersion < this.mutationVersion)) {
      if (this.inFlightWrite) {
        await this.inFlightWrite;
      }
      if (!this.closed && (this.dirty || this.persistedVersion < this.mutationVersion)) {
        await this.persistAsync();
      }
    }
  }

  exec(sql: string): void {
    this.db.exec(sql);
    this.scheduleSave();
  }

  prepare<T = Record<string, any>>(sql: string) {
    const self = this;
    const isInsert = /^\s*INSERT\b/i.test(sql);

    return {
      run(...params: any[]): RunResult {
        try {
          const stmt = self.getStmt(sql);
          stmt.reset();
          if (params.length > 0) stmt.bind(params);
          while (stmt.step()) {
            // Drain any returned rows safely
          }
          stmt.reset();
          const changes = self.db.getRowsModified();
          if (changes > 0) {
            self.scheduleSave();
          }
          const lastInsertRowid = isInsert ? self.readLastInsertRowId() : 0;
          return { changes, lastInsertRowid };
        } catch (err) {
          logger.error('[DB] SQL run error:', { sql: sql.slice(0, 120), error: String(err) });
          throw err;
        }
      },
      get(...params: any[]): T | undefined {
        const stmt = self.getStmt(sql);
        try {
          stmt.reset();
          if (params.length > 0) stmt.bind(params);
          if (stmt.step()) {
            return stmt.getAsObject() as T;
          }
          return undefined;
        } finally {
          stmt.reset();
        }
      },
      all(...params: any[]): T[] {
        const stmt = self.getStmt(sql);
        const rows: T[] = [];
        try {
          stmt.reset();
          if (params.length > 0) stmt.bind(params);
          while (stmt.step()) {
            rows.push(stmt.getAsObject() as T);
          }
          return rows;
        } finally {
          stmt.reset();
        }
      }
    };
  }

  close(): void {
    this.closed = true;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    for (const stmt of this.stmtCache.values()) {
      try {
        stmt.free();
      } catch {}
    }
    this.stmtCache.clear();
    if (this.lastRowIdStmt) {
      try {
        this.lastRowIdStmt.free();
      } catch {}
      this.lastRowIdStmt = null;
    }
    // Always perform a fresh synchronous export on close so in-flight async writes never lose tail mutations
    this.persistSync(true);
    this.db.close();
  }

  getRevision(): number {
    return this.mutationVersion;
  }
}

let activeDb: IDatabase | null = null;
let cleanupTimer: NodeJS.Timeout | null = null;

function resolveSqlJsWasm(file: string): string {
  try {
    const sqlJsDist = path.dirname(require.resolve('sql.js'));
    const candidate = path.join(sqlJsDist, file);
    if (fs.existsSync(candidate)) return candidate;
    const unpacked = candidate.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return unpacked;
    return candidate;
  } catch (err) {
    logger.debug('[DB] Fallback sql.js wasm locateFile:', err);
    return file;
  }
}

export async function initDatabase(dbPath?: string): Promise<IDatabase> {
  if (activeDb) return activeDb;

  const isMemory = dbPath === ':memory:';
  const targetPath = dbPath || path.join(process.cwd(), 'blip.db');

  let engine: IDatabase;

  // Primary path: native better-sqlite3 (WAL, statement-level commits, no full-DB exports).
  const BetterSqlite = isNativeDbKnownBlocked(targetPath, isMemory) ? null : requireBetterSqlite3();
  if (BetterSqlite) {
    try {
      const nativeDb = isMemory
        ? new BetterSqlite(':memory:')
        : new BetterSqlite(targetPath);
      if (!isMemory) {
        nativeDb.pragma('journal_mode = WAL');
      }
      engine = new BetterSqliteEngine(nativeDb);
      logger.info(`[DB] Using better-sqlite3 engine (${isMemory ? ':memory:' : targetPath})`);
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (err?.code === 'ERR_DLOPEN_FAILED' || msg.includes('Application Control')) {
        markNativeDbBlocked(targetPath, isMemory);
        logger.warn('[DB] Native better-sqlite3 blocked by Application Control policy; cached skip marker and using sql.js.');
      } else {
        logger.warn('[DB] better-sqlite3 init failed; falling back to sql.js:', err);
      }
      engine = await initSqlJsEngine(targetPath, isMemory);
    }
  } else {
    engine = await initSqlJsEngine(targetPath, isMemory);
  }

  activeDb = engine;

  runMigrations(engine);
  cleanOldSnippets(engine);

  if (!isMemory && !cleanupTimer) {
    cleanupTimer = setInterval(() => {
      if (activeDb) cleanOldSnippets(activeDb, 7);
    }, 12 * 60 * 60 * 1000);
    if (cleanupTimer.unref) cleanupTimer.unref();
  }

  return engine;
}

async function initSqlJsEngine(targetPath: string, isMemory: boolean): Promise<IDatabase> {
  const SQL = await initSqlJs({
    locateFile: resolveSqlJsWasm
  });

  let dbInstance: SqlJsDatabase;
  if (!isMemory && fs.existsSync(targetPath)) {
    const fileBuffer = fs.readFileSync(targetPath);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  return new SqlJsDatabaseEngine(dbInstance, isMemory ? undefined : targetPath);
}

export function getDb(): IDatabase {
  if (!activeDb) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return activeDb;
}

function runMigrations(db: IDatabase) {
  const requiredIndexes = ['idx_segments_end_start', 'idx_segments_cat_start', 'idx_goals_date'];
  let needsSchemaInit = false;
  try {
    const versionRow = db.prepare<{ value: string }>('SELECT value FROM schema_meta WHERE key = ?').get('schema_version');
    const existingIndexes = db
      .prepare<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('idx_segments_end_start', 'idx_segments_cat_start', 'idx_goals_date')"
      )
      .all();
    const haveAllIndexes = existingIndexes.length === requiredIndexes.length;
    if (Number(versionRow?.value || 0) < 2 || !haveAllIndexes) {
      needsSchemaInit = true;
    }
  } catch {
    needsSchemaInit = true;
  }

  if (needsSchemaInit) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        start_ts INTEGER NOT NULL,
        end_ts INTEGER NOT NULL,
        app TEXT NOT NULL,
        title TEXT,
        category TEXT,
        label TEXT,
        ocr_snippet TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_segments_times ON segments (start_ts, end_ts);
      CREATE INDEX IF NOT EXISTS idx_segments_end_start ON segments (end_ts, start_ts);
      CREATE INDEX IF NOT EXISTS idx_segments_cat_start ON segments (category, start_ts);
      CREATE INDEX IF NOT EXISTS idx_segments_app ON segments (app);

      CREATE TABLE IF NOT EXISTS goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        text TEXT NOT NULL,
        categories_json TEXT NOT NULL,
        apps_json TEXT DEFAULT '[]',
        done INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_goals_date ON goals (date);

      CREATE TABLE IF NOT EXISTS daily_summaries (
        date TEXT PRIMARY KEY,
        json TEXT NOT NULL,
        created_ts INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pet (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL DEFAULT 'cat',
        name TEXT NOT NULL,
        level INTEGER NOT NULL,
        mood INTEGER NOT NULL,
        xp INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_usage (
        date TEXT,
        provider TEXT,
        request_count INTEGER DEFAULT 0,
        token_count INTEGER DEFAULT 0,
        PRIMARY KEY (date, provider)
      );

      CREATE TABLE IF NOT EXISTS classification_cache (
        cache_key TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        label TEXT NOT NULL,
        confidence REAL
      );

      CREATE TABLE IF NOT EXISTS schema_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    const versionRow = db.prepare<{ value: string }>('SELECT value FROM schema_meta WHERE key = ?').get('schema_version');
    const currentVersion = Number(versionRow?.value || 1);
    if (currentVersion < 2) {
      db.prepare(
        `INSERT INTO schema_meta (key, value) VALUES ('schema_version', '2')
         ON CONFLICT(key) DO UPDATE SET value = '2'`
      ).run();
      logger.info(`[DB] Migrated database schema from v${currentVersion} to v2.`);
    }

    const petCols = db.prepare<{ name: string }>('PRAGMA table_info(pet)').all();
    if (!petCols.some((c) => c.name === 'pet_id')) {
      db.exec("ALTER TABLE pet ADD COLUMN pet_id TEXT NOT NULL DEFAULT 'cat'");
    }

    const goalCols = db.prepare<{ name: string }>('PRAGMA table_info(goals)').all();
    if (!goalCols.some((c) => c.name === 'apps_json')) {
      db.exec("ALTER TABLE goals ADD COLUMN apps_json TEXT DEFAULT '[]'");
    }

    const pet = db.prepare<{ id: string }>('SELECT id FROM pet WHERE id = ?').get('pet_default');
    if (!pet) {
      db.prepare('INSERT INTO pet (id, pet_id, name, level, mood, xp) VALUES (?, ?, ?, ?, ?, ?)').run(
        'pet_default',
        'cat',
        'Mochi',
        1,
        80,
        0
      );
    }
  }
}

export function cleanOldSnippets(db: IDatabase, days: number = 7): number {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const result = db.prepare("UPDATE segments SET ocr_snippet = '' WHERE end_ts < ? AND ocr_snippet != ''").run(cutoff);
  return result.changes;
}

const wipeListeners = new Set<() => void>();

export function onDataWipe(listener: () => void): void {
  wipeListeners.add(listener);
}

/** Notifies in-memory caches (settings, classifier, goals, learn rules, activity, handlers) to reset after DB wipe or DB swap. */
export function resetAllInMemoryDbCaches(): void {
  for (const listener of wipeListeners) {
    try {
      listener();
    } catch (err) {
      logger.warn('[DB] Cache wipe listener error:', err);
    }
  }
}

export async function wipeAllUserData(): Promise<void> {
  const db = getDb();
  db.exec(`
    DELETE FROM segments;
    DELETE FROM goals;
    DELETE FROM daily_summaries;
    DELETE FROM daily_usage;
    DELETE FROM classification_cache;
    DELETE FROM settings WHERE key LIKE 'api_key_%' OR key IN ('userRules', 'learn');
    UPDATE pet SET level = 1, mood = 80, xp = 0;
  `);
  resetAllInMemoryDbCaches();
  await db.flush();
}

export function closeDatabase(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}
