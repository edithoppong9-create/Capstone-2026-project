
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const schema = readFileSync(
  path.join(currentDir, 'schema.sql'),
  'utf8'
);

export function createDatabase(dbPath = 'data/ticketing.db') {
  const db = new DatabaseSync(dbPath);

  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(schema);

  const userColumns = db.prepare('PRAGMA table_info(users)').all();

  if (!userColumns.some((column) => column.name === 'password_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  }

  let bookingColumns = db.prepare('PRAGMA table_info(bookings)').all();

  if (!bookingColumns.some((column) => column.name === 'refund_amount_cents')) {
    db.exec(`
      ALTER TABLE bookings
      ADD COLUMN refund_amount_cents INTEGER NOT NULL DEFAULT 0
    `);
  }

  bookingColumns = db.prepare('PRAGMA table_info(bookings)').all();

  if (!bookingColumns.some((column) => column.name === 'refunded_at')) {
    db.exec('ALTER TABLE bookings ADD COLUMN refunded_at TEXT');
  }
  
  bookingColumns = db.prepare('PRAGMA table_info(bookings)').all();

  if (!bookingColumns.some((column) => column.name === 'checked_in_at')) {
    db.exec('ALTER TABLE bookings ADD COLUMN checked_in_at TEXT');
  }

  const tableSql = db.prepare(`
    SELECT sql FROM sqlite_master
    WHERE type = 'table' AND name = 'bookings'
  `).get()?.sql ?? '';

  if (!tableSql.includes("'expired'")) {
    db.exec('PRAGMA foreign_keys = OFF;');

    try {
      db.exec('BEGIN TRANSACTION;');

      db.exec(`
        CREATE TABLE bookings_new (
          id TEXT PRIMARY KEY,
          reference TEXT NOT NULL UNIQUE,
          event_id TEXT NOT NULL,
          tier_id TEXT NOT NULL,
          event_title TEXT NOT NULL,
          tier_name TEXT NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
          user_id TEXT NOT NULL,
          status TEXT NOT NULL CHECK (
            status IN (
              'pending', 'paid', 'cancelled',
              'checked_in', 'refunded', 'expired'
            )
          ),
          created_at TEXT NOT NULL,
          charge_id TEXT,
          paid_at TEXT,
          cancelled_at TEXT,
          refund_amount_cents INTEGER NOT NULL DEFAULT 0,
          refunded_at TEXT,
          checked_in_at TEXT,
          FOREIGN KEY (event_id) REFERENCES events(id),
          FOREIGN KEY (tier_id) REFERENCES ticket_tiers(id),
          FOREIGN KEY (user_id) REFERENCES users(id)
        );

        INSERT INTO bookings_new (
          id, reference, event_id, tier_id,
          event_title, tier_name, quantity,
          total_cents, user_id, status, created_at,
          charge_id, paid_at, cancelled_at,
          refund_amount_cents, refunded_at, checked_in_at
        )
        SELECT
          id, reference, event_id, tier_id,
          event_title, tier_name, quantity,
          total_cents, user_id, status, created_at,
          charge_id, paid_at, cancelled_at,
          refund_amount_cents, refunded_at, checked_in_at
        FROM bookings;

        DROP TABLE bookings;
        ALTER TABLE bookings_new RENAME TO bookings;

        CREATE INDEX IF NOT EXISTS idx_bookings_user
        ON bookings(user_id);

        CREATE INDEX IF NOT EXISTS idx_bookings_event
        ON bookings(event_id);
      `);

      db.exec('COMMIT;');
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
    bookingColumns = db.prepare('PRAGMA table_info(bookings)').all();

  if (!bookingColumns.some((column) => column.name === 'checked_in_at')) {
    db.exec('ALTER TABLE bookings ADD COLUMN checked_in_at TEXT');
  }

  return db;
}
