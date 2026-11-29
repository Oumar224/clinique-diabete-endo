import { type Kysely, sql } from 'kysely'
import { BLANK_FORM_TEMPLATE_SEEDS } from './blank-form-schemas'

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const seed of BLANK_FORM_TEMPLATE_SEEDS) {
    await sql`
      INSERT OR IGNORE INTO blank_form_templates
        (id, code, label, description, category, form_schema, active)
      VALUES (
        ${seed.id}, ${seed.code}, ${seed.label}, ${seed.description},
        ${seed.category}, ${JSON.stringify(seed.formSchema)}, ${seed.active ? 1 : 0}
      )
    `.execute(db)
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const seed of BLANK_FORM_TEMPLATE_SEEDS) {
    await sql`DELETE FROM blank_form_templates WHERE code = ${seed.code}`.execute(db)
  }
}
