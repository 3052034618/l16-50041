const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dbPath = path.join(__dirname, '..', 'storage.db');

let db = null;
let SQL = null;

async function initDatabase() {
  if (db) return db;

  SQL = await initSqlJs();

  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS directories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      parent_id INTEGER,
      user_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      md5 TEXT,
      size INTEGER NOT NULL,
      mime_type TEXT,
      storage_path TEXT NOT NULL,
      directory_id INTEGER,
      user_id INTEGER NOT NULL,
      upload_status TEXT DEFAULT 'pending',
      total_chunks INTEGER DEFAULT 0,
      uploaded_chunks TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shares (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT UNIQUE NOT NULL,
      file_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      expire_at DATETIME,
      download_count INTEGER DEFAULT 0,
      max_downloads INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      file_id INTEGER,
      directory_id INTEGER,
      share_id INTEGER,
      details TEXT,
      ip_address TEXT,
      user_agent TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  try { db.run('CREATE INDEX IF NOT EXISTS idx_files_md5 ON files(md5)'); } catch (e) {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id)'); } catch (e) {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_files_directory ON files(directory_id)'); } catch (e) {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_directories_user ON directories(user_id)'); } catch (e) {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_directories_parent ON directories(parent_id)'); } catch (e) {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_shares_token ON shares(token)'); } catch (e) {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_logs_user ON operation_logs(user_id)'); } catch (e) {}

  const userCountResult = db.exec('SELECT COUNT(*) as count FROM users');
  const userCount = userCountResult[0]?.values[0][0] || 0;
  if (userCount === 0) {
    const hash = crypto.createHash('sha256').update('admin123').digest('hex');
    db.run('INSERT INTO users (username, password) VALUES (?, ?)', ['admin', hash]);
    console.log('Default user created: admin / admin123');
  }

  saveDatabase();
  console.log('Database initialized successfully');
  return db;
}

function saveDatabase() {
  if (!db) return;
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  } catch (err) {
    console.error('Save database error:', err);
  }
}

setInterval(saveDatabase, 3000);

function formatParams(params) {
  if (!Array.isArray(params)) {
    return Object.values(params);
  }
  return params;
}

function run(sql, params = []) {
  const p = formatParams(params);
  const stmt = db.prepare(sql);
  stmt.bind(p);
  stmt.step();
  const lastId = db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
  const changes = db.exec('SELECT changes() AS c')[0].values[0][0];
  stmt.free();
  saveDatabase();
  return { lastInsertRowid: lastId, changes };
}

function get(sql, params = []) {
  const p = formatParams(params);
  const stmt = db.prepare(sql);
  stmt.bind(p);
  if (stmt.step()) {
    const result = stmt.getAsObject();
    stmt.free();
    return result;
  }
  stmt.free();
  return undefined;
}

function all(sql, params = []) {
  const p = formatParams(params);
  const stmt = db.prepare(sql);
  stmt.bind(p);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function prepare(sql) {
  return {
    run(...args) { return run(sql, args.length === 1 && Array.isArray(args[0]) ? args[0] : args); },
    get(...args) { return get(sql, args.length === 1 && Array.isArray(args[0]) ? args[0] : args); },
    all(...args) { return all(sql, args.length === 1 && Array.isArray(args[0]) ? args[0] : args); }
  };
}

function exec(sql) {
  return db.exec(sql);
}

module.exports = {
  initDatabase,
  prepare,
  run,
  get,
  all,
  exec,
  save: saveDatabase
};
