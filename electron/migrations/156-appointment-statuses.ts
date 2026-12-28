import { type Kysely, sql } from 'kysely'

const NEW_STATUSES = "'confirmed','pending','cancelled','done','blocked','waitlisted','postponed','rescheduled'"
const OLD_STATUSES = "'confirmed','pending','cancelled','done'"

async function getAppointmentDdl(db: Kysely<unknown>): Promise<string> {
  const res = await sql<{ sql: string | null }>`
    SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'appointment'
  `.execute(db)
  return res.rows[0]?.sql ?? ''
}

/**
 * Migration 156 — nouveaux statuts du planning.
 *
 * La table appointment de la migration 001 contient un CHECK sur status.
 * SQLite ne permet pas de modifier une contrainte CHECK : on reconstruit la
 * table en conservant les données et les index. Idempotente et réversible.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  const ddl = await getAppointmentDdl(db)
  if (!ddl || ddl.includes("'blocked'")) return

  await sql`PRAGMA foreign_keys = OFF`.execute(db)
  await sql`DROP TABLE IF EXISTS appointment_new`.execute(db)
  await sql`
    CREATE TABLE appointment_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patient(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      motif TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN (${sql.raw(NEW_STATUSES)})),
      medecin_id INTEGER REFERENCES user(id),
      service_id INTEGER REFERENCES services(id),
      care_unit_id INTEGER REFERENCES care_units(id),
      notes TEXT,
      automerge_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`
    INSERT INTO appointment_new (
      id, patient_id, date, time, motif, status, medecin_id,
      service_id, care_unit_id, notes, automerge_id, created_at, updated_at
    )
    SELECT
      id, patient_id, date, time, motif, status, medecin_id,
      service_id, care_unit_id, notes, automerge_id, created_at, updated_at
    FROM appointment
  `.execute(db)

  await sql`DROP TABLE appointment`.execute(db)
  await sql`ALTER TABLE appointment_new RENAME TO appointment`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_appointment_date ON appointment(date)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_appointment_patient ON appointment(patient_id)`.execute(db)
  await sql`PRAGMA foreign_keys = ON`.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const ddl = await getAppointmentDdl(db)
  if (!ddl || !ddl.includes("'blocked'")) return

  await sql`PRAGMA foreign_keys = OFF`.execute(db)
  await sql`DROP TABLE IF EXISTS appointment_old`.execute(db)
  await sql`
    CREATE TABLE appointment_old (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patient(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      motif TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN (${sql.raw(OLD_STATUSES)})),
      medecin_id INTEGER REFERENCES user(id),
      service_id INTEGER REFERENCES services(id),
      care_unit_id INTEGER REFERENCES care_units(id),
      notes TEXT,
      automerge_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`
    INSERT INTO appointment_old (
      id, patient_id, date, time, motif, status, medecin_id,
      service_id, care_unit_id, notes, automerge_id, created_at, updated_at
    )
    SELECT
      id, patient_id, date, time, motif,
      CASE WHEN status IN (${sql.raw(OLD_STATUSES)}) THEN status ELSE 'pending' END,
      medecin_id, service_id, care_unit_id, notes, automerge_id, created_at, updated_at
    FROM appointment
  `.execute(db)

  await sql`DROP TABLE appointment`.execute(db)
  await sql`ALTER TABLE appointment_old RENAME TO appointment`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_appointment_date ON appointment(date)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_appointment_patient ON appointment(patient_id)`.execute(db)
  await sql`PRAGMA foreign_keys = ON`.execute(db)
}
