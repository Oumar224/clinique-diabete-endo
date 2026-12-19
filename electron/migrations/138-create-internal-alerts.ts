import { type Kysely, sql } from 'kysely'

/**
 * Migration 138 — Lot 6 : alertes / communication interne.
 *
 * - `internal_alert` : message ciblé par rôles et/ou utilisateurs ;
 * - `internal_alert_read` : suivi lu/non lu par utilisateur.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS internal_alert (
      id               TEXT PRIMARY KEY,
      title            TEXT NOT NULL,
      message          TEXT NOT NULL,
      severity         TEXT NOT NULL DEFAULT 'info',
      target_roles     TEXT NOT NULL DEFAULT '[]',
      target_user_ids  TEXT NOT NULL DEFAULT '[]',
      created_by       INTEGER,
      created_by_name  TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at       TEXT,
      is_active        INTEGER NOT NULL DEFAULT 1
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_internal_alert_active ON internal_alert(is_active, created_at)`.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS internal_alert_read (
      alert_id  TEXT NOT NULL REFERENCES internal_alert(id) ON DELETE CASCADE,
      user_id   INTEGER NOT NULL,
      read_at   TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (alert_id, user_id)
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_internal_alert_read_user ON internal_alert_read(user_id)`.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS internal_alert_read`.execute(db)
  await sql`DROP TABLE IF EXISTS internal_alert`.execute(db)
}
