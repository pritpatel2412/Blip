import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export async function openWritableSqlite(dbPath, options = {}) {
  try {
    const Database = require('better-sqlite3');
    return new Database(dbPath, options);
  } catch (err) {
    if (err?.code !== 'ERR_DLOPEN_FAILED') throw err;
  }

  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  const initial = fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : undefined;
  const sqlDb = initial ? new SQL.Database(initial) : new SQL.Database();

  return {
    exec(sql) {
      sqlDb.exec(sql);
    },
    prepare(sql) {
      return {
        run(...params) {
          const stmt = sqlDb.prepare(sql);
          try {
            stmt.bind(params);
            stmt.step();
          } finally {
            stmt.free();
          }
          const res = sqlDb.exec('SELECT last_insert_rowid()');
          const lastId = res?.[0]?.values?.[0]?.[0] ?? 0;
          return { lastInsertRowid: lastId, changes: sqlDb.getRowsModified() };
        },
        get(...params) {
          const stmt = sqlDb.prepare(sql);
          try {
            stmt.bind(params);
            return stmt.step() ? stmt.getAsObject() : undefined;
          } finally {
            stmt.free();
          }
        }
      };
    },
    close() {
      if (!options.readonly) {
        const data = sqlDb.export();
        fs.writeFileSync(dbPath, Buffer.from(data));
      }
      sqlDb.close();
    }
  };
}
