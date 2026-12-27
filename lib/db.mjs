import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './util.mjs';

const MSG = `CREATE TABLE IF NOT EXISTS msg(
    conv TEXT NOT NULL, seq INTEGER NOT NULL, role TEXT NOT NULL, provider TEXT, model TEXT,
    text TEXT NOT NULL DEFAULT '', meta TEXT, ts INTEGER, PRIMARY KEY(conv, seq));`;
const VERSION = 7;
export function openDB(file = path.join(DATA, 'hub.db'), { readOnly = false } = {}) {
  if (readOnly) { const d = new DatabaseSync(file, { readOnly: true }); d.exec('PRAGMA busy_timeout=15000'); return d; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file), fresh = !db.prepare(`SELECT 1 FROM sqlite_master WHERE name='conv'`).get();
  db.exec('PRAGMA busy_timeout=15000;'); if (fresh) db.exec('PRAGMA auto_vacuum=INCREMENTAL;');
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA journal_size_limit=16777216;
  CREATE TABLE IF NOT EXISTS conv(
    id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', cwd TEXT, project TEXT, area TEXT NOT NULL,
    model TEXT, effort TEXT, perm TEXT, created INTEGER, updated INTEGER,
    src_provider TEXT, src_id TEXT, src_path TEXT, src_size INTEGER,
    taken_size INTEGER, msgs INTEGER NOT NULL DEFAULT 0,
    ctx INTEGER, win INTEGER, compactions INTEGER NOT NULL DEFAULT 0,
    pinned INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, goal TEXT);
  ${fresh ? MSG : ''}
  CREATE TABLE IF NOT EXISTS bind(
    conv TEXT NOT NULL, provider TEXT NOT NULL, native TEXT NOT NULL, synced INTEGER NOT NULL DEFAULT 0,
    path TEXT, PRIMARY KEY(conv, provider));
  CREATE INDEX IF NOT EXISTS bind_native ON bind(provider, native);
  CREATE TABLE IF NOT EXISTS usage(
    key TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT, ts INTEGER, day TEXT, native TEXT, project TEXT,
    input INTEGER, cached INTEGER, cwrite INTEGER, output INTEGER) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS usage_day ON usage(day);
  CREATE INDEX IF NOT EXISTS usage_native ON usage(provider, native);
  CREATE TABLE IF NOT EXISTS queue(conv TEXT PRIMARY KEY, items TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS files(path TEXT PRIMARY KEY, size INTEGER, mtime INTEGER, err TEXT) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS proj(name TEXT PRIMARY KEY, alias TEXT, pinned INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0);`);
  if (!db.prepare('PRAGMA table_info(conv)').all().some((c) => c.name === 'named')) db.exec('ALTER TABLE conv ADD COLUMN named INTEGER NOT NULL DEFAULT 0');
  if (!db.prepare('PRAGMA table_info(bind)').all().some((c) => c.name === 'rules')) db.exec('ALTER TABLE bind ADD COLUMN rules TEXT');
  if (!db.prepare('PRAGMA table_info(bind)').all().some((c) => c.name === 'mark')) db.exec('ALTER TABLE bind ADD COLUMN mark TEXT');        // 原生会话已经同步到哪里
  if (!db.prepare('PRAGMA table_info(conv)').all().some((c) => c.name === 'fork_at')) db.exec('ALTER TABLE conv ADD COLUMN fork_at TEXT');
  if (!db.prepare('PRAGMA table_info(conv)').all().some((c) => c.name === 'fork_seq')) db.exec('ALTER TABLE conv ADD COLUMN fork_seq INTEGER');
  const v = db.prepare('PRAGMA user_version').get().user_version;
  if (v < VERSION) {
    // 旧版正文表的建法会留下大量空洞；自己产生的对话原样搬过去，导入的旧对话重新读一遍
    if (!fresh && v >= 5) db.exec('DELETE FROM files');        // 标题和过滤规则变了，后台重新过一遍，正文不动
    else if (!fresh) {
      db.exec(`BEGIN IMMEDIATE; ALTER TABLE msg RENAME TO msg_old; ${MSG}
        INSERT INTO msg SELECT conv,seq,role,provider,model,text,meta,ts FROM msg_old WHERE conv LIKE 'hub:%'; DROP TABLE msg_old;
        DELETE FROM usage WHERE key NOT LIKE 'voice:%'; DELETE FROM files; COMMIT; PRAGMA auto_vacuum=INCREMENTAL; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);`);
    }
    db.exec(`PRAGMA user_version=${VERSION}`);
  }
  return db;
}
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
