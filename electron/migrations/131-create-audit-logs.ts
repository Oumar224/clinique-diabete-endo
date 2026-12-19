import { type Kysely, sql } from 'kysely'

/**
 * Migration 131 — Journal d'audit local (inspiré d'Odoo auditlog).
 *
 * Tables locales au poste (non synchronisées Automerge) :
 * - `audit_log` : une entrée par opération (CRUD, action, login/logout, refus) ;
 * - `audit_log_line` : différences avant/après par champ ;
 * - réglage `audit_retention_days = '7'` (purge automatique/quotidienne).
 *
 * Les colonnes `device_id` / `synced_at` préparent une centralisation future.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS audit_log (
      id              TEXT PRIMARY KEY,
      timestamp       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      user_id         INTEGER,
      user_nom        TEXT,
      user_prenom     TEXT,
      user_email      TEXT,
      user_role       TEXT,
      model           TEXT NOT NULL,
      res_id          TEXT,
      method          TEXT NOT NULL,
      channel         TEXT NOT NULL,
      action_label    TEXT,
      status          TEXT NOT NULL DEFAULT 'success',
      error_message   TEXT,
      duration_ms     INTEGER,
      metadata_json   TEXT,
      device_id       TEXT,
      synced_at       TEXT
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS audit_log_line (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      log_id      TEXT NOT NULL REFERENCES audit_log(id) ON DELETE CASCADE,
      field       TEXT NOT NULL,
      old_value   TEXT,
      new_value   TEXT,
      masked      INTEGER NOT NULL DEFAULT 0,
      value_type  TEXT NOT NULL DEFAULT 'string'
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_model ON audit_log(model)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_res_id ON audit_log(res_id)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_method ON audit_log(method)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_status ON audit_log(status)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_line_log_id ON audit_log_line(log_id)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_line_field ON audit_log_line(field)`.execute(db)

  await sql`
    INSERT OR IGNORE INTO app_settings (key, value)
    VALUES ('audit_retention_days', '7')
  `.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS audit_log_line`.execute(db)
  await sql`DROP TABLE IF EXISTS audit_log`.execute(db)
  await sql`DELETE FROM app_settings WHERE key = 'audit_retention_days'`.execute(db)
}
