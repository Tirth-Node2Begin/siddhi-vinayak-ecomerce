import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * ponytail: accounts, addresses, orders and contact messages sit in one SQLite file (Node's own driver) because the PHP API and MySQL don't exist yet.
 * When they do, lib/auth.ts, lib/orders.ts and lib/messages.ts become calls to /api/v1 (backend.md 5) and this file goes away.
 */
let conn: DatabaseSync | undefined;
export const db = () => (conn ??= open());

function open() {
  const dir = process.env.DATA_DIR || "data";
  mkdirSync(dir, { recursive: true });
  const d = new DatabaseSync(join(dir, "accounts.db"));
  d.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, mobile TEXT, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
      fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), label TEXT NOT NULL, name TEXT NOT NULL, mobile TEXT NOT NULL,
      line TEXT NOT NULL, city TEXT NOT NULL, state TEXT NOT NULL, pincode TEXT NOT NULL, is_default INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), key TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'placed',
      items TEXT NOT NULL, address TEXT NOT NULL, business TEXT NOT NULL DEFAULT '', gstin TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', log TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, mobile TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS addresses_user ON addresses (user_id);
    CREATE INDEX IF NOT EXISTS orders_user ON orders (user_id);`);

  const has = new Set(d.prepare("PRAGMA table_info(users)").all().map((c) => c.name));
  for (const col of ["business", "gstin", "photo"]) if (!has.has(col)) d.exec(`ALTER TABLE users ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  return d;
}
