import fs from 'fs';
import path from 'path';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';

export interface IDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: any[]): { changes: number; lastInsertRowid: number | bigint };
    get(...params: any[]): any;
    all(...params: any[]): any[];
  };
  close(): void;
}

class SqlJsAdapter implements IDatabase {
  private db: SqlJsDatabase;
  private filePath?: string;
  private dirty: boolean = false;
  private saveTimer?: NodeJS.Timeout;

  constructor(db: SqlJsDatabase, filePath?: string) {
    this.db = db;
    this.filePath = filePath;
  }

  private scheduleSave() {
    this.dirty = true;
    if (!this.filePath || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.persist();
      this.saveTimer = undefined;
    }, 1000);
    if (this.saveTimer.unref) this.saveTimer.unref();
  }

  public persist() {
    if (!this.filePath || !this.dirty) return;
    try {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, buffer);
      this.dirty = false;
    } catch (err) {
      console.error('[DB] Failed to persist sql.js database:', err);
    }
  }

  exec(sql: string): void {
    this.db.exec(sql);
    this.scheduleSave();
  }

  prepare(sql: string) {
    const self = this;
    return {
      run(...params: any[]) {
        try {
          self.db.run(sql, params);
          self.scheduleSave();
          const res = self.db.exec('SELECT last_insert_rowid() AS id, changes() AS changes;');
          const lastInsertRowid = (res[0]?.values[0]?.[0] as number) || 0;
          const changes = (res[0]?.values[0]?.[1] as number) || 0;
          return { changes, lastInsertRowid };
        } catch (e) {
          console.error('[DB] Error in run:', sql, params, e);
          throw e;
        }
      },
      get(...params: any[]) {
        const stmt = self.db.prepare(sql);
        try {
          if (params.length > 0) stmt.bind(params);
          if (stmt.step()) {
            return stmt.getAsObject();
          }
          return undefined;
        } finally {
          stmt.free();
        }
      },
      all(...params: any[]) {
        const stmt = self.db.prepare(sql);
        const rows: any[] = [];
        try {
          if (params.length > 0) stmt.bind(params);
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
          }
          return rows;
        } finally {
          stmt.free();
        }
      }
    };
  }

  close(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    this.persist();
    this.db.close();
  }
}

class BetterSqliteAdapter implements IDatabase {
  private db: any;

  constructor(db: any) {
    this.db = db;
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  prepare(sql: string) {
    const stmt = this.db.prepare(sql);
    return {
      run(...params: any[]) {
        return stmt.run(...params);
      },
      get(...params: any[]) {
        return stmt.get(...params);
      },
      all(...params: any[]) {
        return stmt.all(...params);
      }
    };
  }

  close(): void {
    this.db.close();
  }
}

let activeDb: IDatabase | null = null;
let currentDbPath: string | null = null;
let cleanupTimer: NodeJS.Timeout | null = null;

function resolveSqlJsWasm(file: string): string {
  try {
    const sqlJsDist = path.dirname(require.resolve('sql.js'));
    const candidate = path.join(sqlJsDist, file);
    if (fs.existsSync(candidate)) return candidate;
    // Handle Electron ASAR unpacked path
    const unpacked = candidate.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return unpacked;
    return candidate;
  } catch {
    return file;
  }
}

export async function initDatabase(dbPath?: string): Promise<IDatabase> {
  if (activeDb) return activeDb;

  const isMemory = dbPath === ':memory:';
  currentDbPath = dbPath || path.join(process.cwd(), 'pet.db');

  // Use better-sqlite3 only when a locally-built Release binary exists (avoids incompatible prebuilds crashing Electron)
  let db: IDatabase | null = null;
  try {
    const pkgDir = path.dirname(require.resolve('better-sqlite3/package.json'));
    const releaseBin = path.join(pkgDir, 'build', 'Release', 'better_sqlite3.node');
    if (fs.existsSync(releaseBin)) {
      const BetterSqlite3 = require('better-sqlite3');
      const bDb = new BetterSqlite3(currentDbPath);
      if (!isMemory) {
        bDb.pragma('journal_mode = WAL');
      }
      db = new BetterSqliteAdapter(bDb);
    }
  } catch {
    db = null;
  }

  if (!db) {
    const SQL = await initSqlJs({
      locateFile: resolveSqlJsWasm
    });
    let dbInstance: SqlJsDatabase;
    if (!isMemory && fs.existsSync(currentDbPath)) {
      const fileBuffer = fs.readFileSync(currentDbPath);
      dbInstance = new SQL.Database(fileBuffer);
    } else {
      dbInstance = new SQL.Database();
    }
    db = new SqlJsAdapter(dbInstance, isMemory ? undefined : currentDbPath);
  }

  activeDb = db;
  runMigrations(db);
  cleanOldSnippets(db);

  // Schedule daily OCR snippet retention cleanup (7 days)
  if (!isMemory && !cleanupTimer) {
    cleanupTimer = setInterval(() => {
      if (activeDb) cleanOldSnippets(activeDb, 7);
    }, 12 * 60 * 60 * 1000);
    if (cleanupTimer.unref) cleanupTimer.unref();
  }

  return db;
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
  `);

  // Safe migrations for pre-existing tables missing newer columns
  try {
    db.exec("ALTER TABLE pet ADD COLUMN pet_id TEXT NOT NULL DEFAULT 'cat'");
  } catch {
    // Column already exists
  }
  try {
    db.exec("ALTER TABLE goals ADD COLUMN apps_json TEXT DEFAULT '[]'");
  } catch {
    // Column already exists
  }

  // Ensure default pet row exists
  const pet = db.prepare('SELECT id FROM pet WHERE id = ?').get('pet_default');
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

export function wipeAllUserData(): void {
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
  if (activeDb instanceof SqlJsAdapter) {
    activeDb.persist();
  }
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
