const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

const db = new DatabaseSync(process.env.DB_PATH || 'care-cloud.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'patient',
    speciality TEXT,
    pharmacy_name TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// A database made by an earlier version may not have the newer columns yet.
const columns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
for (const column of ['speciality', 'pharmacy_name']) {
  if (!columns.includes(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} TEXT`);
}

module.exports = db;
