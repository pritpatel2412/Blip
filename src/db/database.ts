import fs from 'fs';
import path from 'path';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import { logger } from '../main/logger';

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

  constructor(db: SqlJsDatabase, filePath?: string) {
    this.db = db;
    this.filePath = filePath;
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
          self.db.run(sql, params);
          self.scheduleSave();
          const changes = self.db.getRowsModified();
          let lastInsertRowid = 0;
          if (isInsert) {
            const res = self.db.exec('SELECT last_insert_rowid() AS id;');
            lastInsertRowid = Number(res[0]?.values[0]?.[0] || 0);
          }
          return { changes, lastInsertRowid };
        } catch (err) {
          logger.error('[DB] SQL run error:', { sql: sql.slice(0, 120), error: String(err) });
          throw err;
        }
      },
      get(...params: any[]): T | undefined {
        const stmt = self.db.prepare(sql);
        try {
          if (params.length > 0) stmt.bind(params);
          if (stmt.step()) {
            return stmt.getAsObject() as T;
          }
          return undefined;
        } finally {
          stmt.free();
        }
      },
      all(...params: any[]): T[] {
        const stmt = self.db.prepare(sql);
        const rows: T[] = [];
        try {
          if (params.length > 0) stmt.bind(params);
          while (stmt.step()) {
            rows.push(stmt.getAsObject() as T);
          }
          return rows;
        } finally {
          stmt.free();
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
    // Always perform a fresh synchronous export on close so in-flight async writes never lose tail mutations
    this.persistSync(true);
    this.db.close();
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

  const engine = new SqlJsDatabaseEngine(dbInstance, isMemory ? undefined : targetPath);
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

export function getDb(): IDatabase {
  if (!activeDb) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return activeDb;
}

function runMigrations(db: IDatabase) {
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
    CREATE INDEX IF NOT EXISTS idx_segments_app ON segments (app);

    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      text TEXT NOT NULL,
      categories_json TEXT NOT NULL,
      apps_json TEXT DEFAULT '[]',
      done INTEGER NOT NULL DEFAULT 0
    );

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

export function cleanOldSnippets(db: IDatabase, days: number = 7): number {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const result = db.prepare("UPDATE segments SET ocr_snippet = '' WHERE end_ts < ? AND ocr_snippet != ''").run(cutoff);
  return result.changes;
}

const wipeListeners = new Set<() => void>();

export function onDataWipe(listener: () => void): void {
  wipeListeners.add(listener);
}

export async function wipeAllUserData(): Promise<void> {
  const db = getDb();
  db.exec(`
    DELETE FROM segments;
    DELETE FROM goals;
    DELETE FROM daily_summaries;
    DELETE FROM daily_usage;
    DELETE FROM classification_cache;
    DELETE FROM settings WHERE key LIKE 'api_key_%';
    UPDATE pet SET level = 1, mood = 80, xp = 0;
  `);
  for (const listener of wipeListeners) {
    try {
      listener();
    } catch (err) {
      logger.warn('[DB] Cache wipe listener error:', err);
    }
  }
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
