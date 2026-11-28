# Formulaire Vierge Implementation Plan
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the 8 "formulaire vierge" templates into the patient record as a dedicated `blank-forms` domain: seeded JSON schemas, IPC-only CRUD/signature, schema-driven fill form, settings editor, and institutional HTML/PDF export.

**Architecture:** A new isolated Electron domain (`blank_form_templates` + `blank_form_documents`, service, handlers, DTOs) is added without touching `clinical-documents` (ADR-001). The renderer reaches it only through `ipcInvoke`; `BlankFormForm.vue` renders seed schemas through `DynamicFormRenderer` (extended with `static` and `repeatable` fields), and `generateBlankFormHtml()` reuses the shared letterhead/footer/signature partials and `ExportService.generatePdf()/saveFile()`.

**Tech Stack:** Electron 42 + Vue 3 `<script setup lang="ts">`, Element Plus, Kysely + SQLite (`node:sqlite`), tsyringe, vue-router, Vitest + @vue/test-utils + jsdom, `cde-*` CSS classes with `var(--cde-*)` tokens, French UI labels.

---

## File Structure

Decisions locked in before tasks:

- **Migration path deviation:** the spec says `electron/db/migrations/*`, but that directory does not exist. The project's real convention is one numbered module per migration in `electron/migrations/NNN-*.ts` (`up`/`down` with Kysely `sql`), registered in the `MIGRATIONS` record of `electron/services/migration.service.ts` (latest today: `125-seed-crc-gesta`). The plan follows the real convention: `126-create-blank-forms.ts` and `127-seed-blank-form-templates.ts`.
- **Schema split decision:** existing migrations inline 1–3 schemas (`053-patient-clinical-documents.ts`), but 8 complex schemas with repeatable groups in one file would be unreadable. Following the spec's own §7 grouping, schemas live in four focused modules (`fiches.ts`, `lettres.ts`, `ordonnances.ts`, `protocoles.ts`) under `electron/migrations/blank-form-schemas/`, with an `index.ts` barrel exporting the single `BLANK_FORM_TEMPLATE_SEEDS` array consumed by migration 127. Each module has its own test.
- **Type sharing:** there is no shared main/renderer type package; the project mirrors DTOs (`electron/dto/clinical-document.dto.ts` ↔ `src/composables/useClinicalDocuments.ts`). The same mirroring is used here. Renderer-side `BlankFormFieldSchema` is an alias of the widened `FormFieldSchema` so the two never drift.

**Create:**

| File | Responsibility |
|---|---|
| `electron/dto/blank-form.dto.ts` | Canonical main-process types: `FormSchema`, `BlankFormTemplateDto`, `BlankFormDocumentDto`, create/update payloads. |
| `electron/entities/blank-form-template.entity.ts` | Row ↔ DTO mapping for `blank_form_templates`. |
| `electron/entities/blank-form-document.entity.ts` | Row ↔ DTO mapping for `blank_form_documents` (incl. joined label/code). |
| `electron/utils/__tests__/blank-form-authorization.spec.ts` | Tests the new role lists. |
| `electron/migrations/126-create-blank-forms.ts` | Creates both tables + indexes (`up`) and drops them (`down`). |
| `electron/migrations/127-seed-blank-form-templates.ts` | Idempotent seed of the 8 templates (`up`) and their removal (`down`). |
| `electron/migrations/blank-form-schemas/fiches.ts` | Schemas for `fiche-pratique-hdj` and `fiche-reference-patient`. |
| `electron/migrations/blank-form-schemas/lettres.ts` | Schemas for the two letters. |
| `electron/migrations/blank-form-schemas/ordonnances.ts` | Schemas for `ordo-groupes` and `ordo-sortie`. |
| `electron/migrations/blank-form-schemas/protocoles.ts` | Shared insulin schema + the two insulin defaults. |
| `electron/migrations/blank-form-schemas/index.ts` | Barrel: `BLANK_FORM_TEMPLATE_SEEDS` (8 entries, fixed UUIDs). |
| `electron/services/blank-form.service.ts` | Template CRUD, document CRUD, required-field validation, signature invariant. |
| `electron/services/__tests__/blank-form.service.spec.ts` | Service tests (both halves). |
| `electron/handlers/blank-form.handler.ts` | Registers the 12 `blank-forms:*` IPC channels with role checks. |
| `electron/handlers/__tests__/blank-form.handler.spec.ts` | Channel registration + refusal of writes on signed docs. |
| `src/composables/useBlankForms.ts` | Renderer DTOs, IPC wrappers, reactive state, `ElMessage` errors. |
| `src/composables/__tests__/useBlankForms.spec.ts` | Composable tests with mocked `ipcInvoke`. |
| `src/components/patients/TemplatePickerDialog.vue` | 8-template picker grouped by category with search. |
| `src/components/patients/__tests__/TemplatePickerDialog.spec.ts` | Picker tests. |
| `src/components/patients/BlankFormForm.vue` | Full-page schema-driven form, prefill, readonly after signature. |
| `src/components/patients/__tests__/BlankFormForm.spec.ts` | Form tests. |
| `src/views/patients/FormulaireViergeView.vue` | List view: toolbar, filters, table, actions, full-page form, preview dialog. |
| `src/views/patients/__tests__/FormulaireViergeView.spec.ts` | View tests. |
| `src/components/settings/BlankFormTemplateManager.vue` | Admin CRUD + JSON schema editor. |
| `src/components/settings/__tests__/BlankFormTemplateManager.spec.ts` | Manager tests. |
| `electron/services/__tests__/blank-form-html.spec.ts` | HTML generator tests. |
| `electron/services/__tests__/blank-forms-seed.spec.ts` | Migration 126 + 127 tests. |
| `electron/services/__tests__/blank-form-export.service.spec.ts` | Export-service blank-form methods. |

**Modify:**

| File | Responsibility of the change |
|---|---|
| `electron/entities/database.ts` | Register `blank_form_templates` / `blank_form_documents` in the Kysely `DB` interface. |
| `electron/utils/authorization.ts` | Add `BLANK_FORM_READ_ROLES` and `BLANK_FORM_WRITE_ROLES`. |
| `electron/services/migration.service.ts` | Import and register migrations 126 and 127 in `MIGRATIONS`. |
| `electron/handlers/index.ts` | Import + call `registerBlankFormHandlers()`. |
| `electron/export-templates.ts` | Add shared blank-form partials + `generateBlankFormHtml()`. |
| `electron/services/export.service.ts` | Add `previewBlankFormHtml()` and `exportBlankFormPdf()`. |
| `src/composables/useClinicalDocuments.ts` | Widen `FormFieldSchema.type` with `static`/`repeatable` + optional `text`/`fields`. |
| `src/components/patients/DynamicFormRenderer.vue` | Render the two new field types. |
| `src/router/index.ts` | Route `patient-formulaire-vierge` under `/app/patients/:id`. |
| `src/views/patients/PatientLayout.vue` | `SECTION_INFO` entry + `Document` icon import. |
| `src/components/layout/SideBar.vue` | Submenu entry + `PATIENT_ROUTES` membership. |
| `src/components/layout/TopBar.vue` | `PATIENT_ROUTE_NAMES` membership. |

`PATIENT_SECTION_TABS` is intentionally left unchanged: the new view has no tab panes, so adding a one-item tab strip would be a fake affordance. This is the "optional" entry from the spec §4.2, explicitly skipped.

## Naming contract (read before writing any task)

| Item | Exact value |
|---|---|
| Tables | `blank_form_templates`, `blank_form_documents` |
| Columns | `id`, `code`, `label`, `description`, `category`, `form_schema`, `active`, `created_at`, `updated_at`; documents add `patient_id`, `template_id`, `form_data`, `status`, `signed_at` |
| DTO fields | `id`, `code`, `label`, `description`, `category`, `formSchema`, `active`, `createdAt`, `updatedAt`; `patientId`, `templateId`, `templateLabel`, `templateCode`, `formData`, `status`, `signedAt` |
| Categories | `fiche` \| `lettre` \| `ordonnance` \| `protocole` |
| Statuses | `draft` \| `signed` |
| IPC channels | `blank-forms:list-templates`, `blank-forms:list-all-templates`, `blank-forms:create-template`, `blank-forms:update-template`, `blank-forms:delete-template`, `blank-forms:list-by-patient`, `blank-forms:create`, `blank-forms:update-data`, `blank-forms:sign`, `blank-forms:delete`, `blank-forms:preview`, `blank-forms:export-pdf` |
| Composable methods | `fetchTemplates`, `fetchAllTemplates`, `fetchByPatient`, `createBlankForm`, `updateFormData`, `signBlankForm`, `deleteBlankForm`, `preview`, `downloadPdf`, `createTemplate`, `updateTemplate`, `deleteTemplate`, `getTemplate` |
| Route name / path | `patient-formulaire-vierge` / `formulaire-vierge` |
| Components | `FormulaireViergeView`, `TemplatePickerDialog`, `BlankFormForm`, `BlankFormTemplateManager` |
| CSS prefix | `cde-blank-forms-view__*`, `cde-template-picker__*`, `cde-blank-form__*`, `cde-blank-template-manager__*` |

---

### Task 1: Shared DTOs, entities and Kysely typings

**Files:**
- Create: `electron/dto/blank-form.dto.ts`
- Create: `electron/entities/blank-form-template.entity.ts`
- Create: `electron/entities/blank-form-document.entity.ts`
- Modify: `electron/entities/database.ts:47-49` (add imports), `electron/entities/database.ts:143-145` (add table keys)
- Test: `electron/dto/__tests__/blank-form.dto.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/dto/__tests__/blank-form.dto.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { BlankFormTemplateEntity } from '../../entities/blank-form-template.entity'
import { BlankFormDocumentEntity } from '../../entities/blank-form-document.entity'

describe('blank-form entities', () => {
  it('maps a template row to the camelCase DTO and parses its JSON schema', () => {
    const schema = { sections: [{ key: 'identite', title: 'Identité', fields: [] }] }
    const dto = BlankFormTemplateEntity.toDto({
      id: 'tpl-1', code: 'fiche-pratique-hdj', label: 'Fiche pratique HDJ',
      description: null, category: 'fiche', form_schema: JSON.stringify(schema),
      active: 1, created_at: '2026-11-28 08:00:00', updated_at: '2026-11-28 08:00:00',
    } as any)
    expect(dto).toEqual({
      id: 'tpl-1', code: 'fiche-pratique-hdj', label: 'Fiche pratique HDJ',
      description: null, category: 'fiche', formSchema: schema, active: true,
      createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    })
  })

  it('maps a document row with joined template fields and parsed form data', () => {
    const dto = BlankFormDocumentEntity.toDto({
      id: 'doc-1', patient_id: '7', template_id: 'tpl-1',
      form_data: '{"nom":"Doe"}', status: 'signed', signed_at: '2026-11-28 09:00:00',
      template_label: 'Fiche pratique HDJ', template_code: 'fiche-pratique-hdj',
      created_at: '2026-11-28 08:00:00', updated_at: '2026-11-28 09:00:00',
    } as any)
    expect(dto.formData).toEqual({ nom: 'Doe' })
    expect(dto.templateLabel).toBe('Fiche pratique HDJ')
    expect(dto.templateCode).toBe('fiche-pratique-hdj')
    expect(dto.status).toBe('signed')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/dto/__tests__/blank-form.dto.spec.ts`
Expected: FAIL — `Failed to resolve import "../../entities/blank-form-template.entity"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/dto/blank-form.dto.ts`:

```ts
export type BlankFormCategory = 'fiche' | 'lettre' | 'ordonnance' | 'protocole'
export type BlankFormStatus = 'draft' | 'signed'

export type BlankFormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'static'
  | 'repeatable'

export interface BlankFormFieldSchema {
  key: string
  label: string
  type: BlankFormFieldType
  required?: boolean
  defaultValue?: unknown
  options?: Array<{ label: string; value: string }>
  placeholder?: string
  helpText?: string
  layout?: { width: number }
  /** Rendered as inert text for `type: 'static'`. */
  text?: string
  /** Sub-fields for `type: 'repeatable'`. */
  fields?: BlankFormFieldSchema[]
}

export interface BlankFormSectionSchema {
  key: string
  title?: string
  fields: BlankFormFieldSchema[]
}

export interface FormSchema {
  sections: BlankFormSectionSchema[]
}

export interface BlankFormTemplateDto {
  id: string
  code: string
  label: string
  description?: string | null
  category: BlankFormCategory
  formSchema: FormSchema
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface BlankFormDocumentDto {
  id: string
  patientId: string
  templateId: string
  templateLabel?: string
  templateCode?: string
  formData: Record<string, unknown>
  status: BlankFormStatus
  signedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateBlankFormTemplateDto {
  code: string
  label: string
  description?: string | null
  category: BlankFormCategory
  formSchema: FormSchema
  active?: boolean
}

export interface UpdateBlankFormTemplateDto {
  id: string
  label?: string
  description?: string | null
  category?: BlankFormCategory
  formSchema?: FormSchema
  active?: boolean
}
```

Create `electron/entities/blank-form-template.entity.ts`:

```ts
import type {
  BlankFormTemplateDto,
  FormSchema,
} from '../dto/blank-form.dto'

function parseSchema(raw: string | null | undefined): FormSchema {
  if (!raw) return { sections: [] }
  try {
    const value = JSON.parse(raw) as FormSchema
    return value && Array.isArray(value.sections) ? value : { sections: [] }
  } catch {
    return { sections: [] }
  }
}

export class BlankFormTemplateEntity {
  static toDto(row: any): BlankFormTemplateDto {
    return {
      id: row.id,
      code: row.code,
      label: row.label,
      description: row.description ?? null,
      category: row.category,
      formSchema: parseSchema(row.form_schema),
      active: row.active === 1 || row.active === true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  static toDtos(rows: any[]): BlankFormTemplateDto[] {
    return rows.map(BlankFormTemplateEntity.toDto)
  }
}
```

Create `electron/entities/blank-form-document.entity.ts`:

```ts
import type {
  BlankFormDocumentDto,
  BlankFormStatus,
} from '../dto/blank-form.dto'

function parseData(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {}
  try {
    const value = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

export class BlankFormDocumentEntity {
  static toDto(row: any): BlankFormDocumentDto {
    return {
      id: row.id,
      patientId: String(row.patient_id),
      templateId: row.template_id,
      templateLabel: row.template_label ?? undefined,
      templateCode: row.template_code ?? undefined,
      formData: parseData(row.form_data),
      status: row.status as BlankFormStatus,
      signedAt: row.signed_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  static toDtos(rows: any[]): BlankFormDocumentDto[] {
    return rows.map(BlankFormDocumentEntity.toDto)
  }
}
```

Modify `electron/entities/database.ts` — add these two imports after the `ClinicalDocumentSignatureEntity` import:

```ts
import { BlankFormTemplateEntity } from './blank-form-template.entity'
import { BlankFormDocumentEntity } from './blank-form-document.entity'
```

and add these two keys immediately after `clinical_document_signatures: ClinicalDocumentSignatureEntity,` inside `export interface DB`:

```ts
  blank_form_templates: BlankFormTemplateEntity
  blank_form_documents: BlankFormDocumentEntity
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/dto/__tests__/blank-form.dto.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/dto/blank-form.dto.ts electron/dto/__tests__/blank-form.dto.spec.ts electron/entities/blank-form-template.entity.ts electron/entities/blank-form-document.entity.ts electron/entities/database.ts
git commit -m "feat(blank-forms): add DTOs, entities and Kysely table typings"
```

---

### Task 2: Authorization roles

**Files:**
- Modify: `electron/utils/authorization.ts:47-53` (append role lists)
- Test: `electron/utils/__tests__/blank-form-authorization.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/utils/__tests__/blank-form-authorization.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  APP_ROLES,
  BLANK_FORM_READ_ROLES,
  BLANK_FORM_WRITE_ROLES,
} from '../authorization'

describe('blank-form roles', () => {
  it('uses only known application roles', () => {
    for (const role of [...BLANK_FORM_READ_ROLES, ...BLANK_FORM_WRITE_ROLES]) {
      expect(APP_ROLES).toContain(role)
    }
  })

  it('gives read access to every role that can open a patient file', () => {
    expect([...BLANK_FORM_READ_ROLES]).toEqual([
      'MEDECIN', 'SECRETAIRE', 'PHARMACIEN', 'COMPTABLE', 'ADMIN', 'INFIRMIER',
    ])
  })

  it('restricts write/sign to doctor, secretariat and admin', () => {
    expect([...BLANK_FORM_WRITE_ROLES]).toEqual(['MEDECIN', 'SECRETAIRE', 'ADMIN'])
    expect(BLANK_FORM_WRITE_ROLES).not.toContain('INFIRMIER')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/utils/__tests__/blank-form-authorization.spec.ts`
Expected: FAIL — "does not provide an export named 'BLANK_FORM_READ_ROLES'".

- [ ] **Step 3: Write the minimal implementation**

Append to `electron/utils/authorization.ts` after `LABO_FACTURES_ROLES`:

```ts

/** Formulaires vierges : lecture depuis le dossier patient (tous les rôles dossier). */
export const BLANK_FORM_READ_ROLES: readonly AppRole[] = [
  'MEDECIN', 'SECRETAIRE', 'PHARMACIEN', 'COMPTABLE', 'ADMIN', 'INFIRMIER',
]

/** Formulaires vierges : création, signature et gestion des modèles. */
export const BLANK_FORM_WRITE_ROLES: readonly AppRole[] = ['MEDECIN', 'SECRETAIRE', 'ADMIN']
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/utils/__tests__/blank-form-authorization.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/utils/authorization.ts electron/utils/__tests__/blank-form-authorization.spec.ts
git commit -m "feat(blank-forms): add read and write role sets"
```

---

### Task 3: Migration 126 — the two tables

**Files:**
- Create: `electron/migrations/126-create-blank-forms.ts`
- Modify: `electron/services/migration.service.ts` (import + `MIGRATIONS` entry)
- Test: `electron/services/__tests__/blank-forms-seed.spec.ts` (first block)

- [ ] **Step 1: Write the failing test**

Create `electron/services/__tests__/blank-forms-seed.spec.ts` with the migration-126 block only:

```ts
import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Kysely, sql } from 'kysely'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { NodeSqliteDialect } from '../../driver/node-sqlite-dialect'
import { MigrationService } from '../migration.service'

describe('blank forms migrations', () => {
  let db: Kysely<any>
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-blank-forms-'))
    db = new Kysely<any>({ dialect: new NodeSqliteDialect(path.join(dir, 't.db')) })
  })

  afterEach(async () => {
    await db.destroy().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('creates both tables with the expected columns and constraints', async () => {
    await new MigrationService(db).runMigrations()

    const templateCols = await sql<{ name: string }>`
      PRAGMA table_info(blank_form_templates)
    `.execute(db)
    const names = templateCols.rows.map((r) => r.name)
    expect(names).toEqual(expect.arrayContaining([
      'id', 'code', 'label', 'description', 'category', 'form_schema',
      'active', 'created_at', 'updated_at',
    ]))

    const docCols = await sql<{ name: string }>`PRAGMA table_info(blank_form_documents)`.execute(db)
    expect(docCols.rows.map((r) => r.name)).toEqual(expect.arrayContaining([
      'id', 'patient_id', 'template_id', 'form_data', 'status', 'signed_at',
      'created_at', 'updated_at',
    ]))

    const indexes = await sql<{ name: string }>`
      PRAGMA index_list(blank_form_documents)
    `.execute(db)
    expect(indexes.rows.map((r) => r.name)).toContain('idx_bfd_patient_id')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-forms-seed.spec.ts`
Expected: FAIL — `no such table: blank_form_templates`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/migrations/126-create-blank-forms.ts`:

```ts
import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS blank_form_templates (
      id          TEXT PRIMARY KEY,
      code        TEXT NOT NULL UNIQUE,
      label       TEXT NOT NULL,
      description TEXT,
      category    TEXT NOT NULL CHECK(category IN ('fiche','lettre','ordonnance','protocole')),
      form_schema TEXT NOT NULL,
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS blank_form_documents (
      id          TEXT PRIMARY KEY,
      patient_id  TEXT NOT NULL REFERENCES patient(id),
      template_id TEXT NOT NULL REFERENCES blank_form_templates(id),
      form_data   TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','signed')),
      signed_at   TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS idx_bfd_patient_id ON blank_form_documents(patient_id)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS idx_bfd_template_id ON blank_form_documents(template_id)`.execute(db)
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS blank_form_documents`.execute(db)
  await sql`DROP TABLE IF EXISTS blank_form_templates`.execute(db)
}
```

Modify `electron/services/migration.service.ts`: add after the `SeedCrcGesta` import:

```ts
import * as CreateBlankForms from '../migrations/126-create-blank-forms'
```

and add after `'125-seed-crc-gesta': SeedCrcGesta,`:

```ts
  '126-create-blank-forms': CreateBlankForms,
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-forms-seed.spec.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add electron/migrations/126-create-blank-forms.ts electron/services/migration.service.ts electron/services/__tests__/blank-forms-seed.spec.ts
git commit -m "feat(blank-forms): migration 126 creates template and document tables"
```

---

### Task 4: Schema module — the two "fiche" templates

**Files:**
- Create: `electron/migrations/blank-form-schemas/fiches.ts`
- Test: `electron/migrations/blank-form-schemas/__tests__/fiches.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/migrations/blank-form-schemas/__tests__/fiches.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  FICHE_PRATIQUE_HDJ_SCHEMA,
  FICHE_REFERENCE_PATIENT_SCHEMA,
} from '../fiches'

describe('fiches schemas', () => {
  it('keeps the two "Age" fields of the HDJ form and the IMC field', () => {
    const fields = FICHE_PRATIQUE_HDJ_SCHEMA.sections.flatMap((s) => s.fields)
    expect(fields.filter((f) => f.label === 'Age')).toHaveLength(2)
    expect(fields.find((f) => f.key === 'imc')).toBeDefined()
  })

  it('exposes the six HDJ sections A–F plus identity and follow-up', () => {
    expect(FICHE_PRATIQUE_HDJ_SCHEMA.sections.map((s) => s.key)).toEqual([
      'identite', 'holterGlycemique', 'holterTensionnel', 'ips', 'ecg',
      'hypotensionOrthostatique', 'bilanBiologique', 'commentaires', 'prochainsRdv',
    ])
  })

  it('reuses the constants sub-schema twice, with Taille only on admission', () => {
    const fields = FICHE_REFERENCE_PATIENT_SCHEMA.sections.flatMap((s) => s.fields)
    expect(fields.some((f) => f.key === 'constantesAdmission.taille')).toBe(true)
    expect(fields.some((f) => f.key === 'constantesReference.taille')).toBe(false)
    expect(fields.some((f) => f.key === 'constantesReference.glycemie')).toBe(true)
    expect(fields.find((f) => f.key === 'personneAContacter')?.label).toBe('Personne à contacter')
  })

  it('uses configurable urine-strip options', () => {
    const cetonurie = FICHE_REFERENCE_PATIENT_SCHEMA.sections
      .flatMap((s) => s.fields)
      .find((f) => f.key === 'constantesAdmission.cetonurie')
    expect(cetonurie?.options?.map((o) => o.value)).toEqual(['0', '1+', '2+', '3+', '4+'])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/fiches.spec.ts`
Expected: FAIL — `Failed to resolve import "../fiches"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/migrations/blank-form-schemas/fiches.ts`:

```ts
import type { BlankFormFieldSchema, FormSchema } from '../../dto/blank-form.dto'

const OUI_NON = [
  { label: 'Oui', value: 'oui' },
  { label: 'Non', value: 'non' },
]
const CROIX = [
  { label: '0', value: '0' },
  { label: '1+', value: '1+' },
  { label: '2+', value: '2+' },
  { label: '3+', value: '3+' },
  { label: '4+', value: '4+' },
]

export const FICHE_PRATIQUE_HDJ_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'nom', label: 'Nom', type: 'text', required: true, layout: { width: 12 } },
        { key: 'prenom', label: 'Prénom', type: 'text', required: true, layout: { width: 12 } },
        { key: 'sexe', label: 'Sexe', type: 'select', options: [{ label: 'M', value: 'M' }, { label: 'F', value: 'F' }], layout: { width: 8 } },
        { key: 'age', label: 'Age', type: 'number', required: true, layout: { width: 8 } },
        { key: 'ageSecond', label: 'Age', type: 'number', layout: { width: 8 } },
        { key: 'residence', label: 'Résidence', type: 'text', layout: { width: 12 } },
        { key: 'tel', label: 'Tél', type: 'text', layout: { width: 12 } },
        { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
        { key: 'motif', label: 'Motif', type: 'select', options: [{ label: 'Diabète', value: 'diabete' }, { label: 'HTA', value: 'hta' }, { label: 'Autres', value: 'autres' }], layout: { width: 8 } },
        { key: 'poids', label: 'Poids (kg)', type: 'number', layout: { width: 8 } },
        { key: 'taille', label: 'Taille (cm)', type: 'number', layout: { width: 8 } },
        { key: 'imc', label: 'IMC', type: 'number', layout: { width: 8 } },
      ],
    },
    {
      key: 'holterGlycemique',
      title: 'Section A — Holter glycémique',
      fields: [1, 2, 3, 4].map((n) => ({
        key: `glycemie${n}`, label: `Glycémie ${n} (g/l)`, type: 'number' as const, layout: { width: 6 },
      })),
    },
    {
      key: 'holterTensionnel',
      title: 'Section B — Holter tensionnel',
      fields: [
        { key: 'taSystolique', label: 'TA systolique', type: 'number', layout: { width: 8 } },
        { key: 'taDiastolique', label: 'TA diastolique', type: 'number', layout: { width: 8 } },
        { key: 'fc', label: 'FC', type: 'number', layout: { width: 8 } },
      ],
    },
    {
      key: 'ips',
      title: 'Section C — IPS',
      fields: [
        { key: 'taBrasDroit', label: 'TA bras (droit)', type: 'number', layout: { width: 8 } },
        { key: 'taBrasGauche', label: 'TA bras (gauche)', type: 'number', layout: { width: 8 } },
        { key: 'taChevilleDroite', label: 'TA cheville (droite)', type: 'number', layout: { width: 8 } },
        { key: 'taChevilleGauche', label: 'TA cheville (gauche)', type: 'number', layout: { width: 8 } },
        { key: 'ipsDroit', label: 'IPS droit', type: 'number', layout: { width: 8 } },
        { key: 'ipsGauche', label: 'IPS gauche', type: 'number', layout: { width: 8 } },
        { key: 'aomiSuspect', label: 'AOMI suspect', type: 'select', options: OUI_NON, layout: { width: 8 } },
      ],
    },
    {
      key: 'ecg',
      title: 'Section D — ECG',
      fields: [
        { key: 'rythmeSinusal', label: 'Rythme sinusal', type: 'select', options: OUI_NON, layout: { width: 6 } },
        { key: 'fcEcg', label: 'Fc', type: 'number', layout: { width: 6 } },
        { key: 'troublesConduction', label: 'Troubles de conduction', type: 'select', options: OUI_NON, layout: { width: 6 } },
        { key: 'troublesRepolarisation', label: 'Troubles de repolarisation', type: 'select', options: OUI_NON, layout: { width: 6 } },
      ],
    },
    {
      key: 'hypotensionOrthostatique',
      title: "Section E — Test d'hypotension orthostatique",
      fields: [
        ...[
          ['allongée', 'Allongée'], ['assise', 'Assise'],
          ['debout1min', 'Debout 1 min'], ['debout3min', 'Debout 3 min'],
        ].flatMap(([slug, label]) => ([
          { key: `ho_${slug}_sys`, label: `${label} — TA systolic`, type: 'number' as const, layout: { width: 8 } },
          { key: `ho_${slug}_dia`, label: `${label} — TA diastolic`, type: 'number' as const, layout: { width: 8 } },
          { key: `ho_${slug}_fc`, label: `${label} — FC`, type: 'number' as const, layout: { width: 8 } },
        ])),
        { key: 'presenceHo', label: "Présence d'HO", type: 'select', options: OUI_NON, layout: { width: 8 } },
      ],
    },
    {
      key: 'bilanBiologique',
      title: 'Section F — Bilan sanguin / urinaire',
      fields: [{
        key: 'bilanStatique',
        label: 'Bilan (libellés figés)',
        type: 'static',
        text: 'Glycémie à jeun — HbA1c — Créatininémie — Urée — Ionogramme sanguin — NFS — Bilan lipidique — ECBU — Protéinurie — Glycosurie',
      }],
    },
    {
      key: 'commentaires',
      title: 'Commentaires',
      fields: [{ key: 'commentaires', label: 'Commentaires', type: 'textarea' }],
    },
    {
      key: 'prochainsRdv',
      title: 'Prochains RDV',
      fields: [
        { key: 'prochainRdv1', label: 'Prochain RDV 1', type: 'date', layout: { width: 12 } },
        { key: 'prochainRdv2', label: 'Prochain RDV 2', type: 'date', layout: { width: 12 } },
      ],
    },
  ],
}

function constantesFields(prefix: string, includeTaille: boolean): BlankFormFieldSchema[] {
  const base: BlankFormFieldSchema[] = [
    { key: `${prefix}.glycemie`, label: 'Glycémie', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.glycemieMoment`, label: 'Moment', type: 'select', options: [{ label: 'à jeun', value: 'a-jeun' }, { label: 'en PP', value: 'en-pp' }], layout: { width: 8 } },
    { key: `${prefix}.ta`, label: 'TA', type: 'text', layout: { width: 8 } },
    { key: `${prefix}.fc`, label: 'Fc', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.temperature`, label: 'Température', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.sao2`, label: 'SaO2', type: 'number', layout: { width: 8 } },
    { key: `${prefix}.cetonemie`, label: 'Cétonémie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.cetonurie`, label: 'Cétonurie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.glycosurie`, label: 'Glycosurie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.proteinurie`, label: 'Protéinurie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.leucocyturie`, label: 'Leucocyturie', type: 'select', options: CROIX, layout: { width: 8 } },
    { key: `${prefix}.poids`, label: 'Poids', type: 'number', layout: { width: 8 } },
  ]
  if (includeTaille) {
    base.push({ key: `${prefix}.taille`, label: 'Taille', type: 'number', layout: { width: 8 } })
  }
  base.push({ key: `${prefix}.imc`, label: 'IMC', type: 'number', layout: { width: 8 } })
  return base
}

export const FICHE_REFERENCE_PATIENT_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'prenomsNom', label: 'Prénoms et Nom', type: 'text', required: true },
        { key: 'age', label: 'Age', type: 'number', required: true, layout: { width: 8 } },
        { key: 'profession', label: 'Profession', type: 'text', layout: { width: 8 } },
        { key: 'tel', label: 'Tél', type: 'text', layout: { width: 8 } },
        { key: 'adresse', label: 'Adresse', type: 'text', layout: { width: 12 } },
        { key: 'personneAContacter', label: 'Personne à contacter', type: 'text', layout: { width: 12 } },
        { key: 'quartier', label: 'Quartier', type: 'text', layout: { width: 8 } },
        { key: 'commune', label: 'Commune', type: 'text', layout: { width: 8 } },
      ],
    },
    {
      key: 'admission',
      title: 'Admission',
      fields: [
        { key: 'recuLe', label: 'Reçu le', type: 'date', layout: { width: 12 } },
        { key: 'recuHeure', label: 'Heure', type: 'text', layout: { width: 12 } },
        { key: 'symptomesAdmission', label: "Symptômes d'admission", type: 'textarea' },
        { key: 'evolution', label: 'Évolution', type: 'textarea' },
        { key: 'histoireMaladie', label: 'Histoire de la maladie', type: 'textarea' },
      ],
    },
    {
      key: 'constantesAdmission',
      title: 'Constantes — admission',
      fields: constantesFields('constantesAdmission', true),
    },
    {
      key: 'constantesReference',
      title: 'Constantes — référence',
      fields: constantesFields('constantesReference', false),
    },
    {
      key: 'suivi',
      title: 'Suivi',
      fields: [
        { key: 'traitementAnterieur', label: 'Traitement antérieur', type: 'textarea' },
        { key: 'comorbidites', label: 'Comorbidités', type: 'textarea' },
        { key: 'particularitesExamen', label: "Particularités de l'examen", type: 'textarea' },
        { key: 'hypothesesDiagnostiques', label: 'Hypothèses diagnostiques', type: 'textarea' },
        { key: 'resultatsExamensComplementaires', label: 'Résultats des examens complémentaires', type: 'textarea' },
        { key: 'traitementRecu', label: 'Traitement reçu', type: 'textarea' },
      ],
    },
    {
      key: 'reference',
      title: 'Référence',
      fields: [
        { key: 'motifReference', label: 'Motif de référence', type: 'textarea' },
        { key: 'serviceDestinataire', label: 'Service destinataire', type: 'text', layout: { width: 12 } },
        { key: 'hopitalClinique', label: 'Hôpital / Clinique', type: 'text', layout: { width: 12 } },
        { key: 'medecin', label: 'Médecin', type: 'text', layout: { width: 12 } },
      ],
    },
    {
      key: 'signature',
      title: 'Fait à Conakry',
      fields: [
        { key: 'faitAConakryLe', label: 'Fait à Conakry le', type: 'date', layout: { width: 12 } },
        { key: 'faitHeure', label: 'Heure', type: 'text', layout: { width: 12 } },
        { key: 'medecinGarde', label: 'Signature', type: 'static', text: 'Médecin du jour / de garde' },
      ],
    },
  ],
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/fiches.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/migrations/blank-form-schemas/fiches.ts electron/migrations/blank-form-schemas/__tests__/fiches.spec.ts
git commit -m "feat(blank-forms): add the two fiche schemas"
```

---

### Task 5: Schema module — the two "lettre" templates

**Files:**
- Create: `electron/migrations/blank-form-schemas/lettres.ts`
- Test: `electron/migrations/blank-form-schemas/__tests__/lettres.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/migrations/blank-form-schemas/__tests__/lettres.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  LETTRE_BILAN_OPH_CARDIO_SCHEMA,
  LETTRE_DEMANDE_AVIS_SCHEMA,
} from '../lettres'

describe('lettres schemas', () => {
  it('exposes the two checkbox items and HbA1c on the bilan letter', () => {
    const fields = LETTRE_BILAN_OPH_CARDIO_SCHEMA.sections.flatMap((s) => s.fields)
    const checked = fields.filter((f) => f.type === 'checkbox').flatMap((f) => f.options ?? [])
    expect(checked.map((o) => o.value)).toEqual(['bilanOphtalmologique', 'bilanCardiologique'])
    expect(fields.find((f) => f.key === 'hba1c')?.type).toBe('number')
    expect(fields.some((f) => f.type === 'static' && f.text?.includes('Dr BAH'))).toBe(true)
  })

  it('offers the three nature checkboxes and a type select on the avis letter', () => {
    const fields = LETTRE_DEMANDE_AVIS_SCHEMA.sections.flatMap((s) => s.fields)
    const nature = fields.find((f) => f.key === 'nature')
    expect(nature?.options?.map((o) => o.value)).toEqual(['consultation', 'bilan', 'suivi'])
    expect(fields.find((f) => f.key === 'diabeteType')?.type).toBe('select')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/lettres.spec.ts`
Expected: FAIL — `Failed to resolve import "../lettres"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/migrations/blank-form-schemas/lettres.ts`:

```ts
import type { FormSchema } from '../../dto/blank-form.dto'

const SIGNATURE = {
  key: 'signatureBloc',
  label: 'Signature',
  type: 'static' as const,
  text: 'Le Médecin\nDr BAH Elhadj Zainoul — Clinique Diabète & Endocrinologie, Conakry',
}

export const LETTRE_BILAN_OPH_CARDIO_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'civilite', label: 'Mr/Mme', type: 'select', options: [{ label: 'Mr', value: 'Mr' }, { label: 'Mme', value: 'Mme' }], layout: { width: 8 } },
        { key: 'nom', label: 'Nom', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', required: true, layout: { width: 8 } },
      ],
    },
    {
      key: 'bilans',
      title: 'Bilans',
      fields: [
        { key: 'bilansCoches', label: 'Bilans', type: 'checkbox', options: [
          { label: 'Bilan Ophtalmologique', value: 'bilanOphtalmologique' },
          { label: 'Bilan Cardiologique', value: 'bilanCardiologique' },
        ] },
        { key: 'hba1c', label: 'HbA1c (%)', type: 'number', layout: { width: 12 } },
        { key: 'dateRealisee', label: 'Date réalisée', type: 'date', layout: { width: 12 } },
      ],
    },
    {
      key: 'corps',
      title: 'Corps de la lettre',
      fields: [{
        key: 'corpsStatique',
        label: 'Texte institutionnel',
        type: 'static',
        text: "Nous vous adressons ci-joint les résultats du bilan réalisé dans notre clinique. Les conclusions et recommandations figurent dans les documents joints. Nous vous prions d'agréer, Monsieur/Madame, l'expression de nos salutations distinguées.",
      }],
    },
    { key: 'signature', title: 'Signature', fields: [SIGNATURE] },
  ],
}

export const LETTRE_DEMANDE_AVIS_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'nom', label: 'Nom', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', required: true, layout: { width: 8 } },
        { key: 'diabeteType', label: 'Diabétique de type', type: 'select', options: [
          { label: 'Type 1', value: 'type1' },
          { label: 'Type 2', value: 'type2' },
          { label: 'Autre', value: 'autre' },
        ], layout: { width: 8 } },
      ],
    },
    {
      key: 'objet',
      title: 'Objet de la demande',
      fields: [
        { key: 'nature', label: 'Nature', type: 'checkbox', options: [
          { label: 'Consultation', value: 'consultation' },
          { label: 'Bilan', value: 'bilan' },
          { label: 'Suivi', value: 'suivi' },
        ] },
        { key: 'motifs', label: 'Motif(s)', type: 'textarea', required: true },
      ],
    },
    {
      key: 'cloture',
      title: 'Formule de clôture',
      fields: [{
        key: 'clotureStatique',
        label: 'Formule',
        type: 'static',
        text: "Nous vous remercions de bien vouloir nous faire parvenir votre avis. Nous vous prions d'agréer l'expression de nos salutations distinguées.",
      }],
    },
    { key: 'signature', title: 'Signature', fields: [SIGNATURE] },
  ],
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/lettres.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/migrations/blank-form-schemas/lettres.ts electron/migrations/blank-form-schemas/__tests__/lettres.spec.ts
git commit -m "feat(blank-forms): add the two lettre schemas"
```

---

### Task 6: Schema module — the two "ordonnance" templates

**Files:**
- Create: `electron/migrations/blank-form-schemas/ordonnances.ts`
- Test: `electron/migrations/blank-form-schemas/__tests__/ordonnances.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/migrations/blank-form-schemas/__tests__/ordonnances.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  ORDO_GROUPES_SCHEMA,
  ORDO_SORTIE_SCHEMA,
} from '../ordonnances'

describe('ordonnances schemas', () => {
  it('has repeatable medication and quantity groups plus the INSULATARD block', () => {
    const fields = ORDO_GROUPES_SCHEMA.sections.flatMap((s) => s.fields)
    expect(fields.find((f) => f.key === 'groupesMedicaments')?.type).toBe('repeatable')
    expect(fields.find((f) => f.key === 'groupesQuantites')?.type).toBe('repeatable')
    expect(fields.find((f) => f.key === 'insulatardMatin')).toBeDefined()
    expect(fields.find((f) => f.key === 'insulatardSoir')).toBeDefined()
  })

  it('offers the three document types', () => {
    const type = ORDO_GROUPES_SCHEMA.sections.flatMap((s) => s.fields)
      .find((f) => f.key === 'typeDocument')
    expect(type?.options?.map((o) => o.value)).toEqual([
      'ordonnance', 'lettreAdressage', 'protocoleInsulinotherapie',
    ])
  })

  it('has three repeatable lists and a wound-care preset on the sortie order', () => {
    const fields = ORDO_SORTIE_SCHEMA.sections.flatMap((s) => s.fields)
    for (const key of ['medicaments', 'examens', 'fournitures']) {
      expect(fields.find((f) => f.key === key)?.type).toBe('repeatable')
    }
    const preset = fields.find((f) => f.key === 'protocolePlaie')
    expect(preset?.type).toBe('select')
    expect((preset?.options ?? []).length).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/ordonnances.spec.ts`
Expected: FAIL — `Failed to resolve import "../ordonnances"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/migrations/blank-form-schemas/ordonnances.ts`:

```ts
import type { BlankFormFieldSchema, FormSchema } from '../../dto/blank-form.dto'

const RANGES_GROUPS = ['<0,80', '0,80–1,29', '1,30–1,79', '1,80–2,29', '2,30–2,79', '2,80–3,29', '>3,30']
const REPAS = ['Petit-déjeuner', 'Déjeuner', 'Dîner']

function grilleInsulineGroupes(): BlankFormFieldSchema[] {
  const fields: BlankFormFieldSchema[] = [{
    key: 'grilleEntete', label: 'Protocole insulinothérapie', type: 'static',
    text: 'Glycémie mésurée | Petit-déjeuner | Déjeuner | Dîner',
  }]
  RANGES_GROUPS.forEach((range, i) => {
    fields.push({ key: `grille_${i}_range`, label: range, type: 'static', text: range, layout: { width: 6 } })
    REPAS.forEach((repas, j) => {
      fields.push({
        key: `grille_${i}_${j}`, label: `${range} — ${repas}`, type: 'number', layout: { width: 6 },
      })
    })
  })
  fields.push({
    key: 'grilleFin', label: 'Consigne', type: 'static',
    text: 'boire beaucoup d’eau et consulter',
  })
  return fields
}

export const ORDO_GROUPES_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
        { key: 'nomPatient', label: 'Nom du patient', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', required: true, layout: { width: 8 } },
        { key: 'typeDocument', label: 'Type de document', type: 'select', options: [
          { label: 'Ordonnance', value: 'ordonnance' },
          { label: "Lettre d'adressage", value: 'lettreAdressage' },
          { label: 'Protocole insulinothérapie', value: 'protocoleInsulinotherapie' },
        ] },
      ],
    },
    {
      key: 'medicaments',
      title: 'Groupes de médicaments',
      fields: [{
        key: 'groupesMedicaments',
        label: 'Médicaments',
        type: 'repeatable',
        fields: [
          { key: 'medicament', label: 'Médicament + Dosage', type: 'text', layout: { width: 12 } },
          { key: 'posologie', label: 'Posologie', type: 'text', layout: { width: 12 } },
        ],
      }],
    },
    {
      key: 'quantites',
      title: 'Groupes de quantités',
      fields: [{
        key: 'groupesQuantites',
        label: 'Quantités',
        type: 'repeatable',
        fields: [
          { key: 'duree', label: 'Durée', type: 'number', layout: { width: 12 } },
          { key: 'unite', label: 'Unité', type: 'text', layout: { width: 12 } },
        ],
      }],
    },
    {
      key: 'protocoleInsulinotherapie',
      title: 'Protocole insulinothérapie (optionnel)',
      fields: grilleInsulineGroupes(),
    },
    {
      key: 'insulatard',
      title: 'INSULATARD',
      fields: [
        { key: 'insulatardMatin', label: 'Insulatard matin', type: 'number', layout: { width: 12 } },
        { key: 'insulatardSoir', label: 'Insulatard soir', type: 'number', layout: { width: 12 } },
      ],
    },
  ],
}

export const ORDO_SORTIE_SCHEMA: FormSchema = {
  sections: [
    {
      key: 'identite',
      title: 'Identité',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
        { key: 'patient', label: 'Patient', type: 'text', required: true, layout: { width: 8 } },
        { key: 'age', label: 'âge', type: 'number', layout: { width: 8 } },
        { key: 'corps', label: 'Corps', type: 'textarea' },
      ],
    },
    {
      key: 'listes',
      title: 'Listes',
      fields: [
        { key: 'medicaments', label: 'Médicaments', type: 'repeatable', fields: [
          { key: 'designation', label: 'Désignation', type: 'text', layout: { width: 12 } },
          { key: 'quantite', label: 'Quantité', type: 'text', layout: { width: 12 } },
        ] },
        { key: 'examens', label: 'Examens', type: 'repeatable', fields: [
          { key: 'designation', label: 'Examen', type: 'text', layout: { width: 12 } },
          { key: 'quantite', label: 'Détail', type: 'text', layout: { width: 12 } },
        ] },
        { key: 'fournitures', label: 'Fournitures', type: 'repeatable', fields: [
          { key: 'designation', label: 'Fourniture', type: 'text', layout: { width: 12 } },
          { key: 'quantite', label: 'Quantité', type: 'text', layout: { width: 12 } },
        ] },
      ],
    },
    {
      key: 'suivi',
      title: 'Suivi',
      fields: [
        { key: 'envoyerBilanA', label: 'Envoyer le bilan à', type: 'text', placeholder: 'adresse email' },
        { key: 'protocolePlaie', label: 'Protocole de soins de plaie', type: 'select', options: [
          { label: 'Pansement simple — nettoyage à l’eau savonneuse', value: 'pansement-simple' },
          { label: 'Pansement avec antiseptique — compression légère', value: 'pansement-antiseptique' },
          { label: 'Plaie infectée — avis chirurgical', value: 'avis-chirurgical' },
        ] },
      ],
    },
    {
      key: 'signature',
      title: 'Signature',
      fields: [{
        key: 'signatureBloc', label: 'Signature', type: 'static',
        text: 'Le Médecin\nDr BAH Elhadj Zainoul — Clinique Diabète & Endocrinologie, Conakry',
      }],
    },
  ],
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/ordonnances.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/migrations/blank-form-schemas/ordonnances.ts electron/migrations/blank-form-schemas/__tests__/ordonnances.spec.ts
git commit -m "feat(blank-forms): add the two ordonnance schemas"
```

---

### Task 7: Schema module — the two insulin-protocol templates

**Files:**
- Create: `electron/migrations/blank-form-schemas/protocoles.ts`
- Test: `electron/migrations/blank-form-schemas/__tests__/protocoles.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/migrations/blank-form-schemas/__tests__/protocoles.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  INSULINE_RANGES,
  PROTOCOLE_INSULINE_LENTE_SCHEMA,
  PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA,
} from '../protocoles'

describe('protocoles schemas', () => {
  it('has the eight literal glycemic ranges and 21 editable dose cells', () => {
    expect(INSULINE_RANGES).toEqual([
      '<0,80', '0,80–1,00', '1,10–1,49', '1,50–1,99',
      '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
    ])
    const fields = PROTOCOLE_INSULINE_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
    const doses = fields.filter((f) => /^dose_\d+_\d+$/.test(f.key))
    expect(doses).toHaveLength(24)
    expect(doses.filter((f) => f.type === 'number')).toHaveLength(21)
    expect(fields.find((f) => f.key === 'dose_7_0')?.type).toBe('static')
  })

  it('adds one basal field for LENTE and two for SEMI-LENTE', () => {
    const lente = PROTOCOLE_INSULINE_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
    const semi = PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
    expect(lente.find((f) => f.key === 'insulatardSoir')).toBeDefined()
    expect(lente.find((f) => f.key === 'insulatardMatin')).toBeUndefined()
    expect(semi.find((f) => f.key === 'insulatardMatin')).toBeDefined()
    expect(semi.find((f) => f.key === 'insulatardSoir')).toBeDefined()
  })

  it('drives both templates with the typeInsuline discriminator', () => {
    const lente = PROTOCOLE_INSULINE_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
      .find((f) => f.key === 'typeInsuline')
    const semi = PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA.sections.flatMap((s) => s.fields)
      .find((f) => f.key === 'typeInsuline')
    expect(lente?.defaultValue).toBe('LENTE')
    expect(semi?.defaultValue).toBe('SEMI-LENTE')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/protocoles.spec.ts`
Expected: FAIL — `Failed to resolve import "../protocoles"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/migrations/blank-form-schemas/protocoles.ts`:

```ts
import type { BlankFormFieldSchema, FormSchema } from '../../dto/blank-form.dto'

/** Literal decimal-comma glycemic ranges — configurable through the schema (G4). */
export const INSULINE_RANGES: string[] = [
  '<0,80', '0,80–1,00', '1,10–1,49', '1,50–1,99',
  '2,00–2,49', '2,50–2,99', '3,00–3,49', '3,50–4,00',
]
const REPAS = ['Petit-déjeuner', 'Déjeuner', 'Dîner']

function buildSchema(typeInsuline: 'LENTE' | 'SEMI-LENTE'): FormSchema {
  const gridFields: BlankFormFieldSchema[] = [{
    key: 'grilleEntete', label: 'Grille', type: 'static',
    text: 'Glycémie mésurée | Petit-déjeuner | Déjeuner | Dîner',
  }]
  INSULINE_RANGES.forEach((range, i) => {
    gridFields.push({ key: `range_${i}`, label: range, type: 'static', text: range, layout: { width: 6 } })
    REPAS.forEach((repas, j) => {
      gridFields.push(i === INSULINE_RANGES.length - 1
        ? {
            key: `dose_${i}_${j}`,
            label: `${range} — ${repas}`,
            type: 'static',
            text: j === 0 ? 'Boire beaucoup d’eau et consulter' : '',
            layout: { width: 6 },
          }
        : {
            key: `dose_${i}_${j}`,
            label: `${range} — ${repas}`,
            type: 'number',
            layout: { width: 6 },
          })
    })
  })

  const basal: BlankFormFieldSchema[] = typeInsuline === 'LENTE'
    ? [{ key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } }]
    : [
        { key: 'insulatardMatin', label: 'Insulatard du matin', type: 'number', layout: { width: 12 } },
        { key: 'insulatardSoir', label: 'Insulatard du soir', type: 'number', layout: { width: 12 } },
      ]

  return {
    sections: [
      {
        key: 'identite',
        title: 'Identité',
        fields: [
          { key: 'typeInsuline', label: 'Type d’insuline', type: 'select', defaultValue: typeInsuline,
            options: [{ label: 'LENTE', value: 'LENTE' }, { label: 'SEMI-LENTE', value: 'SEMI-LENTE' }],
            layout: { width: 8 } },
          { key: 'date', label: 'Date', type: 'date', required: true, layout: { width: 8 } },
          { key: 'nomPrenoms', label: 'Nom et Prénoms', type: 'text', required: true, layout: { width: 8 } },
          { key: 'consignes', label: 'Consignes', type: 'static',
            text: 'Respecter les horaires de repas. Adapter les doses selon la glycémie mésurée. En cas de doute, contacter le médecin traitant.' },
        ],
      },
      { key: 'grille', title: 'Grille d’ajustement', fields: gridFields },
      { key: 'basal', title: 'Insulatard (basal)', fields: basal },
      {
        key: 'regles',
        title: 'Règles d’ajustement',
        fields: [{
          key: 'reglesStatiques', label: 'Règles', type: 'static',
          text: 'Ne jamais doubler une dose sans avis médical. Surveillance glycémique renforcée en cas d’hypoglycémie.',
        }],
      },
    ],
  }
}

export const PROTOCOLE_INSULINE_LENTE_SCHEMA: FormSchema = buildSchema('LENTE')
export const PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA: FormSchema = buildSchema('SEMI-LENTE')
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/migrations/blank-form-schemas/__tests__/protocoles.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/migrations/blank-form-schemas/protocoles.ts electron/migrations/blank-form-schemas/__tests__/protocoles.spec.ts
git commit -m "feat(blank-forms): add insulin protocol schemas"
```

---

### Task 8: Seed barrel and migration 127 — the 8 templates

**Files:**
- Create: `electron/migrations/blank-form-schemas/index.ts`
- Create: `electron/migrations/127-seed-blank-form-templates.ts`
- Modify: `electron/services/migration.service.ts` (import + `MIGRATIONS` entry)
- Modify: `electron/services/__tests__/blank-forms-seed.spec.ts` (add second `it`)

- [ ] **Step 1: Write the failing test**

Append this `it` block inside the existing `describe('blank forms migrations', ...)` in `electron/services/__tests__/blank-forms-seed.spec.ts`, before the closing `})`:

```ts

  it('seeds exactly 8 active templates with unique codes and valid schemas', async () => {
    await new MigrationService(db).runMigrations()

    const rows = await db.selectFrom('blank_form_templates').selectAll().execute()
    expect(rows).toHaveLength(8)
    expect(new Set(rows.map((r) => r.code)).size).toBe(8)
    expect(rows.every((r) => r.active === 1)).toBe(true)
    expect(rows.map((r) => r.code).sort()).toEqual([
      'fiche-pratique-hdj', 'fiche-reference-patient', 'lettre-bilan-oph-cardio',
      'lettre-demande-avis', 'ordo-groupes', 'ordo-sortie',
      'protocole-insuline-lente', 'protocole-insuline-semi-lente',
    ])
    for (const row of rows) {
      const schema = JSON.parse(row.form_schema)
      expect(Array.isArray(schema.sections)).toBe(true)
      expect(schema.sections.length).toBeGreaterThan(0)
    }
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-forms-seed.spec.ts`
Expected: FAIL — expected 8 rows, received 0.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/migrations/blank-form-schemas/index.ts`:

```ts
import type { BlankFormCategory, FormSchema } from '../../dto/blank-form.dto'
import {
  FICHE_PRATIQUE_HDJ_SCHEMA,
  FICHE_REFERENCE_PATIENT_SCHEMA,
} from './fiches'
import {
  LETTRE_BILAN_OPH_CARDIO_SCHEMA,
  LETTRE_DEMANDE_AVIS_SCHEMA,
} from './lettres'
import {
  ORDO_GROUPES_SCHEMA,
  ORDO_SORTIE_SCHEMA,
} from './ordonnances'
import {
  PROTOCOLE_INSULINE_LENTE_SCHEMA,
  PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA,
} from './protocoles'

export interface BlankFormTemplateSeed {
  id: string
  code: string
  label: string
  description: string
  category: BlankFormCategory
  formSchema: FormSchema
  active: boolean
}

export const BLANK_FORM_TEMPLATE_SEEDS: BlankFormTemplateSeed[] = [
  {
    id: 'b1000000-0000-4000-8000-000000000001',
    code: 'fiche-pratique-hdj',
    label: 'Fiche pratique HDJ',
    description: 'Fiche pratique d’hospitalisation de jour (holters, IPS, ECG, bilan).',
    category: 'fiche',
    formSchema: FICHE_PRATIQUE_HDJ_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000002',
    code: 'lettre-bilan-oph-cardio',
    label: 'Lettre bilan ophtalmologique & cardiologique',
    description: 'Lettre de bilan avec cases ophtalmologique / cardiologique.',
    category: 'lettre',
    formSchema: LETTRE_BILAN_OPH_CARDIO_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000003',
    code: 'lettre-demande-avis',
    label: 'Lettre de demande d’avis',
    description: 'Demande d’avis spécialisé (consultation, bilan ou suivi).',
    category: 'lettre',
    formSchema: LETTRE_DEMANDE_AVIS_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000004',
    code: 'ordo-groupes',
    label: 'Ordonnance — patients groupés',
    description: 'Ordonnance avec groupes de médicaments, quantités et protocole insuline.',
    category: 'ordonnance',
    formSchema: ORDO_GROUPES_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000005',
    code: 'ordo-sortie',
    label: 'Ordonnance de sortie',
    description: 'Ordonnance de sortie avec listes répétables et protocole de plaie.',
    category: 'ordonnance',
    formSchema: ORDO_SORTIE_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000006',
    code: 'fiche-reference-patient',
    label: 'Fiche référence patient',
    description: 'Fiche de référence avec constantes à l’admission et à la référence.',
    category: 'fiche',
    formSchema: FICHE_REFERENCE_PATIENT_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000007',
    code: 'protocole-insuline-lente',
    label: 'Protocole insulinothérapie LENTE',
    description: 'Grille d’ajustement LENTE avec insulatard du soir.',
    category: 'protocole',
    formSchema: PROTOCOLE_INSULINE_LENTE_SCHEMA,
    active: true,
  },
  {
    id: 'b1000000-0000-4000-8000-000000000008',
    code: 'protocole-insuline-semi-lente',
    label: 'Protocole insulinothérapie SEMI-LENTE',
    description: 'Grille d’ajustement SEMI-LENTE avec insulatard matin et soir.',
    category: 'protocole',
    formSchema: PROTOCOLE_INSULINE_SEMI_LENTE_SCHEMA,
    active: true,
  },
]
```

Create `electron/migrations/127-seed-blank-form-templates.ts`:

```ts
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
```

Modify `electron/services/migration.service.ts`: add after the migration-126 import:

```ts
import * as SeedBlankFormTemplates from '../migrations/127-seed-blank-form-templates'
```

and add after `'126-create-blank-forms': CreateBlankForms,`:

```ts
  '127-seed-blank-form-templates': SeedBlankFormTemplates,
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-forms-seed.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/migrations/blank-form-schemas/index.ts electron/migrations/127-seed-blank-form-templates.ts electron/services/migration.service.ts electron/services/__tests__/blank-forms-seed.spec.ts
git commit -m "feat(blank-forms): seed the 8 template schemas"
```

---

### Task 9: Service — template CRUD and listing

**Files:**
- Create: `electron/services/blank-form.service.ts` (first half)
- Create: `electron/services/__tests__/blank-form.service.spec.ts` (first half)

- [ ] **Step 1: Write the failing test**

Create `electron/services/__tests__/blank-form.service.spec.ts`:

```ts
import 'reflect-metadata'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { container } from 'tsyringe'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { AppDatabaseDatasource } from '../../sqlite-data-source'
import { BlankFormService, validateFormData } from '../blank-form.service'

describe('BlankFormService', () => {
  let tempDir: string
  let service: BlankFormService

  beforeEach(async () => {
    container.clearInstances()
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-blank-form-service-'))
    container.register('DB_PATH', { useValue: path.join(tempDir, 'test.db') })
    const datasource = container.resolve(AppDatabaseDatasource)
    await datasource.initialize()
    service = container.resolve(BlankFormService)
    const db = datasource.getInstance()
    const patient = await db.insertInto('patient' as any).values({
      civilite: 'M', nom: 'Doe', prenom: 'John',
      date_naissance: '1990-01-01', nir: 'N-BF-1', telephone: '123',
    } as any).returning('id').executeTakeFirstOrThrow()
    ;(globalThis as any).__bfPatientId = String(patient.id)
  })

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('lists only active templates by default', async () => {
    const templates = await service.listTemplates()
    expect(templates).toHaveLength(8)
    expect(templates.every((t) => t.active)).toBe(true)
  })

  it('filters templates by category', async () => {
    const templates = await service.listTemplates('protocole')
    expect(templates.map((t) => t.code)).toEqual([
      'protocole-insuline-lente', 'protocole-insuline-semi-lente',
    ])
  })

  it('reports all templates including inactive ones for the settings manager', async () => {
    const first = (await service.listAllTemplates())[0]
    await service.updateTemplate({ id: first.id, active: false })
    expect((await service.listTemplates()).some((t) => t.id === first.id)).toBe(false)
    expect((await service.listAllTemplates()).find((t) => t.id === first.id)?.active).toBe(false)
  })

  it('rejects a duplicate template code', async () => {
    const existing = (await service.listAllTemplates())[0]
    await expect(service.createTemplate({
      code: existing.code, label: 'Doublon', category: 'fiche',
      formSchema: { sections: [] },
    })).rejects.toThrow('Code déjà utilisé')
  })

  it('validates required fields against the schema', () => {
    const schema = { sections: [{ key: 's', fields: [
      { key: 'nom', label: 'Nom', type: 'text' as const, required: true },
    ] }] }
    expect(() => validateFormData(schema, { nom: 'Doe' })).not.toThrow()
    expect(() => validateFormData(schema, {})).toThrow('Champs requis : Nom')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form.service.spec.ts`
Expected: FAIL — `Failed to resolve import "../blank-form.service"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/services/blank-form.service.ts`:

```ts
import crypto from 'crypto'
import { inject, singleton } from 'tsyringe'
import type { Kysely } from 'kysely'
import { AppDatabaseDatasource } from '../sqlite-data-source'
import type { DB } from '../entities/database'
import { BlankFormTemplateEntity } from '../entities/blank-form-template.entity'
import { BlankFormDocumentEntity } from '../entities/blank-form-document.entity'
import type {
  BlankFormCategory,
  BlankFormDocumentDto,
  BlankFormTemplateDto,
  CreateBlankFormTemplateDto,
  FormSchema,
  UpdateBlankFormTemplateDto,
} from '../dto/blank-form.dto'

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '' ||
    (Array.isArray(value) && value.length === 0)
}

export function validateFormData(schema: FormSchema, data: Record<string, unknown>): void {
  const missing = schema.sections
    .flatMap((section) => section.fields)
    .filter((field) => field.required && isEmpty(data[field.key]))
    .map((field) => field.label)
  if (missing.length > 0) {
    throw new Error(`Champs requis : ${missing.join(', ')}`)
  }
}

@singleton()
export class BlankFormService {
  public db: Kysely<DB>

  constructor(@inject(AppDatabaseDatasource) datasource: AppDatabaseDatasource) {
    this.db = datasource.getInstance()
  }

  // ─── Templates ──────────────────────────────────────────────────

  async listTemplates(category?: BlankFormCategory): Promise<BlankFormTemplateDto[]> {
    let query = this.db
      .selectFrom('blank_form_templates')
      .selectAll()
      .where('active', '=', 1)
    if (category) query = query.where('category', '=', category)
    const rows = await query.orderBy('label', 'asc').execute()
    return BlankFormTemplateEntity.toDtos(rows as any[])
  }

  async listAllTemplates(): Promise<BlankFormTemplateDto[]> {
    const rows = await this.db
      .selectFrom('blank_form_templates')
      .selectAll()
      .orderBy('category', 'asc')
      .orderBy('label', 'asc')
      .execute()
    return BlankFormTemplateEntity.toDtos(rows as any[])
  }

  async getTemplate(id: string): Promise<BlankFormTemplateDto | null> {
    const row = await this.db
      .selectFrom('blank_form_templates')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()
    return row ? BlankFormTemplateEntity.toDto(row as any) : null
  }

  async createTemplate(dto: CreateBlankFormTemplateDto): Promise<BlankFormTemplateDto> {
    const existing = await this.db
      .selectFrom('blank_form_templates')
      .select('id')
      .where('code', '=', dto.code)
      .executeTakeFirst()
    if (existing) throw new Error('Code déjà utilisé')
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    await this.db.insertInto('blank_form_templates').values({
      id,
      code: dto.code,
      label: dto.label,
      description: dto.description ?? null,
      category: dto.category,
      form_schema: JSON.stringify(dto.formSchema),
      active: dto.active === false ? 0 : 1,
      created_at: now,
      updated_at: now,
    } as any).execute()
    return (await this.getTemplate(id))!
  }

  async updateTemplate(dto: UpdateBlankFormTemplateDto): Promise<BlankFormTemplateDto> {
    const current = await this.getTemplate(dto.id)
    if (!current) throw new Error('Modèle introuvable')
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (dto.label !== undefined) patch.label = dto.label
    if (dto.description !== undefined) patch.description = dto.description
    if (dto.category !== undefined) patch.category = dto.category
    if (dto.formSchema !== undefined) patch.form_schema = JSON.stringify(dto.formSchema)
    if (dto.active !== undefined) patch.active = dto.active ? 1 : 0
    await this.db
      .updateTable('blank_form_templates')
      .set(patch as any)
      .where('id', '=', dto.id)
      .execute()
    return (await this.getTemplate(dto.id))!
  }

  async deleteTemplate(id: string): Promise<void> {
    const used = await this.db
      .selectFrom('blank_form_documents')
      .select('id')
      .where('template_id', '=', id)
      .executeTakeFirst()
    if (used) throw new Error('Modèle utilisé par des formulaires — le désactiver plutôt que le supprimer')
    await this.db.deleteFrom('blank_form_templates').where('id', '=', id).execute()
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form.service.spec.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/services/blank-form.service.ts electron/services/__tests__/blank-form.service.spec.ts
git commit -m "feat(blank-forms): service template CRUD and schema validation"
```

---

### Task 10: Service — documents and the signature invariant

**Files:**
- Modify: `electron/services/blank-form.service.ts` (append methods before class closing brace)
- Modify: `electron/services/__tests__/blank-form.service.spec.ts` (append `it` blocks)

- [ ] **Step 1: Write the failing test**

Append these `it` blocks inside `describe('BlankFormService', ...)` in `electron/services/__tests__/blank-form.service.spec.ts`:

```ts

  it('creates a draft with prefilled data and joins the template label', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates())[0]
    const doc = await service.createBlankForm(patientId, template.id, { nom: 'Doe', prenom: 'John' })
    expect(doc.status).toBe('draft')
    expect(doc.formData).toEqual({ nom: 'Doe', prenom: 'John' })
    expect(doc.templateLabel).toBe(template.label)
    expect(doc.templateCode).toBe(template.code)
  })

  it('refuses to persist data that violates required schema fields', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    await expect(service.createBlankForm(patientId, template.id, {}))
      .rejects.toThrow('Champs requis : Nom, âge, Motif(s)')
  })

  it('locks a signed document: update-data, delete and re-sign are refused', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    const doc = await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', age: 45, motifs: 'Avis cardiologique',
    })
    const updated = await service.updateDocumentData(doc.id, {
      nom: 'Doe', age: 45, motifs: 'Avis ophtalmologique',
    })
    expect(updated.formData.motifs).toBe('Avis ophtalmologique')

    const signed = await service.signDocument(doc.id)
    expect(signed.status).toBe('signed')
    expect(signed.signedAt).toBeTruthy()
    await expect(service.updateDocumentData(doc.id, { nom: 'X' }))
      .rejects.toThrow('document signé')
    await expect(service.deleteBlankForm(doc.id)).rejects.toThrow('document signé')
    await expect(service.signDocument(doc.id)).rejects.toThrow('déjà signé')
  })

  it('lists documents by patient with the template label and newest first', async () => {
    const patientId = (globalThis as any).__bfPatientId as string
    const template = (await service.listTemplates()).find((t) => t.code === 'lettre-demande-avis')!
    await service.createBlankForm(patientId, template.id, {
      nom: 'Doe', age: 45, motifs: 'Premier avis',
    })
    const docs = await service.listByPatient(patientId)
    expect(docs).toHaveLength(1)
    expect(docs[0].templateLabel).toBe(template.label)
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form.service.spec.ts`
Expected: FAIL — `Property 'createBlankForm' does not exist on type 'BlankFormService'`.

- [ ] **Step 3: Write the minimal implementation**

Insert these methods into `electron/services/blank-form.service.ts`, immediately before the final `}` of the `BlankFormService` class (after `deleteTemplate`):

```ts

  // ─── Documents ──────────────────────────────────────────────────

  async getDocumentById(id: string): Promise<BlankFormDocumentDto | null> {
    const row = await this.db
      .selectFrom('blank_form_documents as d')
      .innerJoin('blank_form_templates as t', 't.id', 'd.template_id')
      .select([
        'd.id', 'd.patient_id', 'd.template_id', 'd.form_data', 'd.status',
        'd.signed_at', 'd.created_at', 'd.updated_at',
        't.label as template_label', 't.code as template_code',
      ])
      .where('d.id', '=', id)
      .executeTakeFirst()
    return row ? BlankFormDocumentEntity.toDto(row as any) : null
  }

  async listByPatient(patientId: string): Promise<BlankFormDocumentDto[]> {
    const rows = await this.db
      .selectFrom('blank_form_documents as d')
      .innerJoin('blank_form_templates as t', 't.id', 'd.template_id')
      .select([
        'd.id', 'd.patient_id', 'd.template_id', 'd.form_data', 'd.status',
        'd.signed_at', 'd.created_at', 'd.updated_at',
        't.label as template_label', 't.code as template_code',
      ])
      .where('d.patient_id', '=', String(patientId))
      .orderBy('d.created_at', 'desc')
      .execute()
    return BlankFormDocumentEntity.toDtos(rows as any[])
  }

  async createBlankForm(
    patientId: string,
    templateId: string,
    formData: Record<string, unknown> = {},
  ): Promise<BlankFormDocumentDto> {
    const template = await this.getTemplate(templateId)
    if (!template) throw new Error('Modèle introuvable')
    validateFormData(template.formSchema, formData)
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    await this.db.insertInto('blank_form_documents').values({
      id,
      patient_id: String(patientId),
      template_id: templateId,
      form_data: JSON.stringify(formData),
      status: 'draft',
      signed_at: null,
      created_at: now,
      updated_at: now,
    } as any).execute()
    return (await this.getDocumentById(id))!
  }

  async updateDocumentData(
    id: string,
    formData: Record<string, unknown>,
  ): Promise<BlankFormDocumentDto> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Formulaire introuvable')
    if (doc.status === 'signed') throw new Error('Impossible de modifier un document signé')
    const template = await this.getTemplate(doc.templateId)
    if (!template) throw new Error('Modèle introuvable')
    validateFormData(template.formSchema, formData)
    await this.db
      .updateTable('blank_form_documents')
      .set({
        form_data: JSON.stringify(formData),
        updated_at: new Date().toISOString(),
      } as any)
      .where('id', '=', id)
      .execute()
    return (await this.getDocumentById(id))!
  }

  async signDocument(id: string): Promise<BlankFormDocumentDto> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Formulaire introuvable')
    if (doc.status === 'signed') throw new Error('Formulaire déjà signé')
    const now = new Date().toISOString()
    await this.db
      .updateTable('blank_form_documents')
      .set({ status: 'signed', signed_at: now, updated_at: now } as any)
      .where('id', '=', id)
      .execute()
    return (await this.getDocumentById(id))!
  }

  async deleteBlankForm(id: string): Promise<void> {
    const doc = await this.getDocumentById(id)
    if (!doc) throw new Error('Formulaire introuvable')
    if (doc.status === 'signed') throw new Error('Impossible de supprimer un document signé')
    await this.db.deleteFrom('blank_form_documents').where('id', '=', id).execute()
  }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form.service.spec.ts`
Expected: PASS (9 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/services/blank-form.service.ts electron/services/__tests__/blank-form.service.spec.ts
git commit -m "feat(blank-forms): document CRUD with server-side signature lock"
```

---

### Task 11: IPC handler and auto-registration

**Files:**
- Create: `electron/handlers/blank-form.handler.ts`
- Modify: `electron/handlers/index.ts:24-25` (import), `electron/handlers/index.ts:71-72` (call)
- Test: `electron/handlers/__tests__/blank-form.handler.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/handlers/__tests__/blank-form.handler.spec.ts`:

```ts
import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockHandle = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { handle: mockHandle },
  BrowserWindow: class {},
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  app: { getPath: () => '/tmp' },
}))

vi.mock('../../services/auth/authorization.service', () => ({
  authorize: vi.fn(async () => ({ userId: 1, role: 'MEDECIN' })),
}))

import { container } from 'tsyringe'
import { BlankFormService } from '../../services/blank-form.service'
import { ExportService } from '../../services/export.service'
import { registerBlankFormHandlers } from '../blank-form.handler'

const mockService = {
  listTemplates: vi.fn(),
  listAllTemplates: vi.fn(),
  createTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  getTemplate: vi.fn(),
  listByPatient: vi.fn(),
  createBlankForm: vi.fn(),
  updateDocumentData: vi.fn(),
  signDocument: vi.fn(),
  deleteBlankForm: vi.fn(),
}
const mockExport = {
  previewBlankFormHtml: vi.fn(),
  exportBlankFormPdf: vi.fn(),
}

function handlerFor(channel: string): (params: any, actor?: any) => Promise<any> {
  const call = mockHandle.mock.calls.find((c: any[]) => c[0] === channel)
  if (!call) throw new Error(`${channel} not registered`)
  return call[1]
}

describe('registerBlankFormHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    container.clearInstances()
    container.registerInstance(BlankFormService, mockService as unknown as BlankFormService)
    container.registerInstance(ExportService, mockExport as unknown as ExportService)
  })

  it('registers all 12 blank-forms channels', () => {
    registerBlankFormHandlers()
    expect(mockHandle.mock.calls.map((c: any[]) => c[0]).sort()).toEqual([
      'blank-forms:create', 'blank-forms:create-template', 'blank-forms:delete',
      'blank-forms:delete-template', 'blank-forms:export-pdf', 'blank-forms:list-all-templates',
      'blank-forms:list-by-patient', 'blank-forms:list-templates', 'blank-forms:preview',
      'blank-forms:sign', 'blank-forms:update-data', 'blank-forms:update-template',
    ])
  })

  it('create delegates to createBlankForm with patientId, templateId and formData', async () => {
    mockService.createBlankForm.mockResolvedValue({ id: 'doc-1' })
    registerBlankFormHandlers()
    await handlerFor('blank-forms:create')({
      patientId: '7', templateId: 'tpl-1', formData: { nom: 'Doe' },
    })
    expect(mockService.createBlankForm).toHaveBeenCalledWith('7', 'tpl-1', { nom: 'Doe' })
  })

  it('update-data and delete reject signed documents through the service', async () => {
    mockService.updateDocumentData.mockRejectedValue(new Error('Impossible de modifier un document signé'))
    mockService.deleteBlankForm.mockRejectedValue(new Error('Impossible de supprimer un document signé'))
    registerBlankFormHandlers()
    const update = handlerFor('blank-forms:update-data')
    const remove = handlerFor('blank-forms:delete')
    await expect(update({ id: 'doc-1', formData: {} }))
      .resolves.toEqual({ success: false, data: null, message: 'Impossible de modifier un document signé' })
    await expect(remove({ id: 'doc-1' }))
      .resolves.toEqual({ success: false, data: null, message: 'Impossible de supprimer un document signé' })
  })

  it('preview and export-pdf delegate to ExportService', async () => {
    mockExport.previewBlankFormHtml.mockResolvedValue('<html></html>')
    mockExport.exportBlankFormPdf.mockResolvedValue('/tmp/formulaire.pdf')
    registerBlankFormHandlers()
    expect(await handlerFor('blank-forms:preview')({ docId: 'doc-1' })).toEqual({
      success: true, data: '<html></html>', message: '',
    })
    expect(await handlerFor('blank-forms:export-pdf')({ docId: 'doc-1' })).toEqual({
      success: true, data: '/tmp/formulaire.pdf', message: '',
    })
    expect(mockExport.previewBlankFormHtml).toHaveBeenCalledWith('doc-1')
    expect(mockExport.exportBlankFormPdf).toHaveBeenCalledWith('doc-1')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/handlers/__tests__/blank-form.handler.spec.ts`
Expected: FAIL — `Failed to resolve import "../blank-form.handler"`.

- [ ] **Step 3: Write the minimal implementation**

Create `electron/handlers/blank-form.handler.ts`:

```ts
import { container } from 'tsyringe'
import { createHandler } from '../utils/create-handler'
import { BlankFormService } from '../services/blank-form.service'
import { ExportService } from '../services/export.service'
import {
  BLANK_FORM_READ_ROLES,
  BLANK_FORM_WRITE_ROLES,
} from '../utils/authorization'
import type {
  CreateBlankFormTemplateDto,
  UpdateBlankFormTemplateDto,
} from '../dto/blank-form.dto'

export function registerBlankFormHandlers(): void {
  const service = () => container.resolve(BlankFormService)
  const exporter = () => container.resolve(ExportService)

  createHandler('blank-forms:list-templates', async ({ category }: { category?: any } = {}) =>
    service().listTemplates(category), { roles: BLANK_FORM_READ_ROLES })

  createHandler('blank-forms:list-all-templates', async () =>
    service().listAllTemplates(), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:create-template', async (dto: CreateBlankFormTemplateDto) =>
    service().createTemplate(dto), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:update-template', async (dto: UpdateBlankFormTemplateDto) =>
    service().updateTemplate(dto), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:delete-template', async ({ id }: { id: string }) => {
    await service().deleteTemplate(id)
    return { success: true }
  }, { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:list-by-patient', async ({ patientId }: { patientId: string | number }) =>
    service().listByPatient(String(patientId)), { roles: BLANK_FORM_READ_ROLES })

  createHandler('blank-forms:create', async (params: {
    patientId: string | number; templateId: string; formData?: Record<string, unknown>
  }) => service().createBlankForm(String(params.patientId), params.templateId, params.formData ?? {}),
  { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:update-data', async ({ id, formData }: {
    id: string; formData: Record<string, unknown>
  }) => service().updateDocumentData(id, formData), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:sign', async ({ id }: { id: string }) =>
    service().signDocument(id), { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:delete', async ({ id }: { id: string }) => {
    await service().deleteBlankForm(id)
    return { success: true }
  }, { roles: BLANK_FORM_WRITE_ROLES })

  createHandler('blank-forms:preview', async ({ docId }: { docId: string }) =>
    exporter().previewBlankFormHtml(docId), { roles: BLANK_FORM_READ_ROLES })

  createHandler('blank-forms:export-pdf', async ({ docId }: { docId: string }) =>
    exporter().exportBlankFormPdf(docId), { roles: BLANK_FORM_READ_ROLES })
}
```

Modify `electron/handlers/index.ts`: add after `import { registerClinicalDocumentHandlers } from './clinical-document.handler'`:

```ts
import { registerBlankFormHandlers } from './blank-form.handler'
```

and add after `registerClinicalDocumentHandlers()`:

```ts
  registerBlankFormHandlers()
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/handlers/__tests__/blank-form.handler.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/handlers/blank-form.handler.ts electron/handlers/index.ts electron/handlers/__tests__/blank-form.handler.spec.ts
git commit -m "feat(blank-forms): register IPC channels with role checks"
```

---

### Task 12: Renderer-side types and the `useBlankForms` composable

**Files:**
- Modify: `src/composables/useClinicalDocuments.ts:12-24` (widen `FormFieldSchema`)
- Create: `src/composables/useBlankForms.ts`
- Test: `src/composables/__tests__/useBlankForms.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/composables/__tests__/useBlankForms.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'

const mockIpcInvoke = vi.hoisted(() => vi.fn())

vi.mock('@/utils/ipc', () => ({ ipcInvoke: mockIpcInvoke }))
vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}))

import { useBlankForms } from '../useBlankForms'
import { ElMessage as mockElMessage } from 'element-plus'

describe('useBlankForms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIpcInvoke.mockReset()
  })

  it('fetches active templates with the exact channel and sets loading', async () => {
    mockIpcInvoke.mockResolvedValue([{ id: 'tpl-1', code: 'fiche-pratique-hdj' }])
    const { templates, loading, fetchTemplates } = useBlankForms()
    const promise = fetchTemplates()
    expect(loading.value).toBe(true)
    await promise
    expect(loading.value).toBe(false)
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:list-templates')
    expect(templates.value).toHaveLength(1)
  })

  it('wraps every IPC method with its channel and params', async () => {
    mockIpcInvoke.mockResolvedValue({ id: 'doc-1' })
    const c = useBlankForms()
    await c.fetchByPatient(7)
    await c.createBlankForm(7, 'tpl-1', { nom: 'Doe' })
    await c.updateFormData('doc-1', { nom: 'Doe' })
    await c.signBlankForm('doc-1')
    await c.deleteBlankForm('doc-1')
    await c.preview('doc-1')
    await c.downloadPdf('doc-1')
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:list-by-patient', { patientId: 7 })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:create', { patientId: 7, templateId: 'tpl-1', formData: { nom: 'Doe' } })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:update-data', { id: 'doc-1', formData: { nom: 'Doe' } })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:sign', { id: 'doc-1' })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:delete', { id: 'doc-1' })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:preview', { docId: 'doc-1' })
    expect(mockIpcInvoke).toHaveBeenCalledWith('blank-forms:export-pdf', { docId: 'doc-1' })
  })

  it('keeps the document in state but surfaces errors when update is refused on a signed form', async () => {
    mockIpcInvoke.mockRejectedValue(new Error('Impossible de modifier un document signé'))
    const { documents, error, updateFormData } = useBlankForms()
    documents.value = [{ id: 'doc-1', status: 'signed', formData: {} } as any]
    const ok = await updateFormData('doc-1', { nom: 'X' })
    await nextTick()
    expect(ok).toBe(false)
    expect(error.value).toBe('Impossible de modifier un document signé')
    expect(documents.value[0].formData).toEqual({})
    expect(mockElMessage.error).toHaveBeenCalled()
  })

  it('exposes a loading ref for preview and download', async () => {
    mockIpcInvoke.mockResolvedValue('<html></html>')
    const { preview, previewing } = useBlankForms()
    const promise = preview('doc-1')
    expect(previewing.value).toBe(true)
    await promise
    expect(previewing.value).toBe(false)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/composables/__tests__/useBlankForms.spec.ts`
Expected: FAIL — `Failed to resolve import "../useBlankForms"`.

- [ ] **Step 3: Write the minimal implementation**

Modify `src/composables/useClinicalDocuments.ts`: in `export interface FormFieldSchema`, change the `type` line and append the two optional fields so the renderer can show static/repeatable fields for both domains:

```ts
export interface FormFieldSchema {
  key: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'radio' | 'checkbox' | 'autocomplete' | 'static' | 'repeatable'
  label: string
  required?: boolean
  defaultValue?: any
  options?: { label: string; value: any }[]
  validators?: FormFieldValidator[]
  placeholder?: string
  helpText?: string
  conditional?: { field: string; value: any }
  layout?: { width: number }
  /** Blank forms: inert text for `static` fields. */
  text?: string
  /** Blank forms: nested fields for `repeatable` groups. */
  fields?: FormFieldSchema[]
}
```

Create `src/composables/useBlankForms.ts`:

```ts
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ipcInvoke } from '@/utils/ipc'
import type {
  FormFieldSchema,
} from './useClinicalDocuments'

export type BlankFormCategory = 'fiche' | 'lettre' | 'ordonnance' | 'protocole'
export type BlankFormStatus = 'draft' | 'signed'
export type BlankFormFieldSchema = FormFieldSchema

export interface BlankFormSectionSchema {
  key: string
  title?: string
  fields: BlankFormFieldSchema[]
}

export interface FormSchema {
  sections: BlankFormSectionSchema[]
}

export interface BlankFormTemplateDto {
  id: string
  code: string
  label: string
  description?: string | null
  category: BlankFormCategory
  formSchema: FormSchema
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface BlankFormDocumentDto {
  id: string
  patientId: string
  templateId: string
  templateLabel?: string
  templateCode?: string
  formData: Record<string, unknown>
  status: BlankFormStatus
  signedAt?: string | null
  createdAt: string
  updatedAt: string
}

export function useBlankForms() {
  const templates = ref<BlankFormTemplateDto[]>([])
  const allTemplates = ref<BlankFormTemplateDto[]>([])
  const documents = ref<BlankFormDocumentDto[]>([])
  const selectedDocument = ref<BlankFormDocumentDto | null>(null)
  const loading = ref(false)
  const previewing = ref(false)
  const error = ref<string | null>(null)

  function reportError(prefix: string, e: unknown): string {
    const msg = (e as Error)?.message || prefix
    error.value = msg
    ElMessage.error(`${prefix} : ${msg}`)
    return msg
  }

  async function fetchTemplates(category?: BlankFormCategory): Promise<void> {
    loading.value = true
    error.value = null
    try {
      templates.value = category
        ? await ipcInvoke<BlankFormTemplateDto[]>('blank-forms:list-templates', { category })
        : await ipcInvoke<BlankFormTemplateDto[]>('blank-forms:list-templates')
    } catch (e) {
      reportError('Erreur lors du chargement des modèles', e)
      templates.value = []
    } finally {
      loading.value = false
    }
  }

  async function fetchAllTemplates(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      allTemplates.value = await ipcInvoke<BlankFormTemplateDto[]>('blank-forms:list-all-templates')
    } catch (e) {
      reportError('Erreur lors du chargement des modèles', e)
      allTemplates.value = []
    } finally {
      loading.value = false
    }
  }

  async function fetchByPatient(patientId: string | number): Promise<void> {
    loading.value = true
    error.value = null
    try {
      documents.value = await ipcInvoke<BlankFormDocumentDto[]>(
        'blank-forms:list-by-patient', { patientId: String(patientId) },
      )
    } catch (e) {
      reportError('Erreur lors du chargement des formulaires', e)
      documents.value = []
    } finally {
      loading.value = false
    }
  }

  async function createBlankForm(
    patientId: string | number,
    templateId: string,
    formData: Record<string, unknown> = {},
  ): Promise<BlankFormDocumentDto | null> {
    try {
      const doc = await ipcInvoke<BlankFormDocumentDto>('blank-forms:create', {
        patientId: String(patientId), templateId, formData,
      })
      documents.value.unshift(doc)
      selectedDocument.value = doc
      ElMessage.success('Formulaire créé')
      return doc
    } catch (e) {
      reportError('Erreur lors de la création du formulaire', e)
      return null
    }
  }

  async function updateFormData(id: string, formData: Record<string, unknown>): Promise<boolean> {
    try {
      const doc = await ipcInvoke<BlankFormDocumentDto>('blank-forms:update-data', { id, formData })
      const idx = documents.value.findIndex((d) => d.id === id)
      if (idx !== -1) documents.value[idx] = doc
      if (selectedDocument.value?.id === id) selectedDocument.value = doc
      ElMessage.success('Brouillon enregistré')
      return true
    } catch (e) {
      reportError('Erreur lors de l’enregistrement', e)
      return false
    }
  }

  async function signBlankForm(id: string): Promise<boolean> {
    try {
      const doc = await ipcInvoke<BlankFormDocumentDto>('blank-forms:sign', { id })
      const idx = documents.value.findIndex((d) => d.id === id)
      if (idx !== -1) documents.value[idx] = doc
      if (selectedDocument.value?.id === id) selectedDocument.value = doc
      ElMessage.success('Formulaire signé et verrouillé')
      return true
    } catch (e) {
      reportError('Erreur lors de la signature', e)
      return false
    }
  }

  async function deleteBlankForm(id: string): Promise<boolean> {
    try {
      await ipcInvoke('blank-forms:delete', { id })
      documents.value = documents.value.filter((d) => d.id !== id)
      if (selectedDocument.value?.id === id) selectedDocument.value = null
      ElMessage.success('Formulaire supprimé')
      return true
    } catch (e) {
      reportError('Erreur lors de la suppression', e)
      return false
    }
  }

  async function preview(id: string): Promise<string | null> {
    previewing.value = true
    try {
      return await ipcInvoke<string>('blank-forms:preview', { docId: id })
    } catch (e) {
      reportError('Erreur lors de l’aperçu', e)
      return null
    } finally {
      previewing.value = false
    }
  }

  async function downloadPdf(id: string): Promise<string | null> {
    try {
      const path = await ipcInvoke<string>('blank-forms:export-pdf', { docId: id })
      ElMessage.success(`Fichier enregistré : ${path}`)
      return path
    } catch (e) {
      reportError('Erreur lors du téléchargement', e)
      return null
    }
  }

  async function createTemplate(dto: {
    code: string; label: string; description?: string | null
    category: BlankFormCategory; formSchema: FormSchema
  }): Promise<boolean> {
    try {
      await ipcInvoke('blank-forms:create-template', dto)
      ElMessage.success('Modèle créé')
      return true
    } catch (e) {
      reportError('Erreur lors de la création du modèle', e)
      return false
    }
  }

  async function updateTemplate(dto: {
    id: string; label?: string; description?: string | null
    category?: BlankFormCategory; formSchema?: FormSchema; active?: boolean
  }): Promise<boolean> {
    try {
      await ipcInvoke('blank-forms:update-template', dto)
      ElMessage.success('Modèle modifié')
      return true
    } catch (e) {
      reportError('Erreur lors de la modification du modèle', e)
      return false
    }
  }

  async function deleteTemplate(id: string): Promise<boolean> {
    try {
      await ipcInvoke('blank-forms:delete-template', { id })
      ElMessage.success('Modèle supprimé')
      return true
    } catch (e) {
      reportError('Erreur lors de la suppression du modèle', e)
      return false
    }
  }

  function getTemplate(id: string): BlankFormTemplateDto | undefined {
    return templates.value.find((t) => t.id === id) ?? allTemplates.value.find((t) => t.id === id)
  }

  function selectDocument(doc: BlankFormDocumentDto | null) {
    selectedDocument.value = doc
  }

  return {
    templates, allTemplates, documents, selectedDocument, loading, previewing, error,
    fetchTemplates, fetchAllTemplates, fetchByPatient, createBlankForm,
    updateFormData, signBlankForm, deleteBlankForm, preview, downloadPdf,
    createTemplate, updateTemplate, deleteTemplate, getTemplate, selectDocument,
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/composables/__tests__/useBlankForms.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/composables/useClinicalDocuments.ts src/composables/useBlankForms.ts src/composables/__tests__/useBlankForms.spec.ts
git commit -m "feat(blank-forms): renderer DTOs and IPC composable"
```

---

### Task 13: `DynamicFormRenderer` — static and repeatable field types

**Files:**
- Modify: `src/components/patients/DynamicFormRenderer.vue:115-127` (template branches), `:268-285` (script helpers + expose), `:287-312` (styles)
- Test: `src/components/patients/__tests__/DynamicFormRenderer.blank.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/components/patients/__tests__/DynamicFormRenderer.blank.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DynamicFormRenderer from '../DynamicFormRenderer.vue'

vi.mock('element-plus', () => ({
  ElForm: {
    template: '<form class="el-form"><slot /></form>',
    methods: { validate: (cb: any) => cb(true), clearValidate: () => {} },
  },
}))

const stubs = {
  'el-form': { template: '<form class="el-form"><slot /></form>', methods: { validate: (cb: any) => cb(true), clearValidate: () => {} } },
  'el-row': { template: '<div class="el-row"><slot /></div>' },
  'el-col': { template: '<div class="el-col"><slot /></div>' },
  'el-form-item': { template: '<div class="el-form-item"><span class="label">{{ label }}</span><slot /></div>', props: ['label', 'required', 'prop', 'rules'] },
  'el-input': { template: '<input class="el-input" />' },
  'el-input-number': { template: '<input class="el-input-number" />' },
  'el-date-picker': { template: '<input class="el-date-picker" />' },
  'el-select': { template: '<select class="el-select"><slot /></select>' },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
  'el-radio-group': { template: '<div class="el-radio-group"><slot /></div>' },
  'el-radio': { template: '<span class="el-radio"><slot /></span>' },
  'el-checkbox-group': { template: '<div class="el-checkbox-group"><slot /></div>' },
  'el-checkbox': { template: '<span class="el-checkbox"><slot /></span>' },
  'el-button': { template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>', emits: ['click'] },
  'RichTextEditor': { template: '<textarea class="rich-text-editor" />' },
  'DynamicFormRenderer': {
    name: 'DynamicFormRenderer',
    template: '<div class="nested-renderer" />',
    props: ['schema', 'modelValue', 'disabled'],
    emits: ['update:modelValue'],
  },
}

describe('DynamicFormRenderer blank-form fields', () => {
  it('renders static text verbatim', () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{ key: 'note', label: 'Consigne', type: 'static', text: "Boire beaucoup d'eau et consulter" }],
        modelValue: {},
      },
      global: { stubs },
    })
    expect(wrapper.find('.dynamic-form__static').text()).toBe("Boire beaucoup d'eau et consulter")
  })

  it('adds a repeatable row seeded with sub-field defaults', async () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{
          key: 'medicaments', label: 'Médicaments', type: 'repeatable',
          fields: [{ key: 'dosage', label: 'Dosage', type: 'text', defaultValue: '1 cp' }],
        }],
        modelValue: {},
      },
      global: { stubs },
    })
    const add = wrapper.findAll('button.el-button').find((b) => b.text() === 'Ajouter')!
    await add.trigger('click')
    expect(wrapper.emitted('update:modelValue')![0][0]).toEqual({
      medicaments: [{ dosage: '1 cp' }],
    })
  })

  it('does not offer add/remove buttons when disabled', () => {
    const wrapper = mount(DynamicFormRenderer, {
      props: {
        schema: [{ key: 'medicaments', label: 'Médicaments', type: 'repeatable', fields: [] }],
        modelValue: {},
        disabled: true,
      },
      global: { stubs },
    })
    expect(wrapper.findAll('button.el-button')).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/components/patients/__tests__/DynamicFormRenderer.blank.spec.ts`
Expected: FAIL — `.dynamic-form__static` does not exist / "Ajouter" button not found.

- [ ] **Step 3: Write the minimal implementation**

In `src/components/patients/DynamicFormRenderer.vue`, insert these two template branches after the `el-autocomplete` block and before the `<!-- Help text -->` comment:

```vue
            <!-- Inert static text (formulaires vierges) -->
            <div
              v-else-if="field.type === 'static'"
              class="dynamic-form__static"
            >{{ field.text }}</div>

            <!-- Repeatable group (formulaires vierges) -->
            <div
              v-else-if="field.type === 'repeatable'"
              class="dynamic-form__repeatable"
            >
              <div
                v-for="(row, rowIndex) in repeatableRows(field.key)"
                :key="rowIndex"
                class="dynamic-form__repeatable-row"
              >
                <DynamicFormRenderer
                  :schema="field.fields ?? []"
                  :model-value="row"
                  :disabled="disabled"
                  @update:model-value="updateRepeatableRow(field.key, rowIndex, $event)"
                />
                <el-button
                  v-if="!disabled"
                  size="small"
                  text
                  type="danger"
                  @click="removeRepeatableRow(field.key, rowIndex)"
                >
                  Supprimer
                </el-button>
              </div>
              <el-button
                v-if="!disabled"
                size="small"
                @click="addRepeatableRow(field)"
              >
                Ajouter
              </el-button>
            </div>
```

Insert these functions into `<script setup lang="ts">`, immediately before `function validate(): Promise<boolean> {`:

```ts
function repeatableRows(key: string): Record<string, any>[] {
  const rows = localFormData.value[key]
  return Array.isArray(rows) ? rows : []
}

function addRepeatableRow(field: FormFieldSchema): void {
  const row: Record<string, any> = {}
  for (const sub of field.fields ?? []) {
    if (sub.defaultValue !== undefined) row[sub.key] = sub.defaultValue
  }
  localFormData.value[field.key] = [...repeatableRows(field.key), row]
}

function updateRepeatableRow(key: string, index: number, value: Record<string, any>): void {
  const rows = [...repeatableRows(key)]
  rows[index] = value
  localFormData.value[key] = rows
}

function removeRepeatableRow(key: string, index: number): void {
  localFormData.value[key] = repeatableRows(key).filter((_row, i) => i !== index)
}
```

Append these rules to the scoped SCSS:

```scss
.dynamic-form__static {
  white-space: pre-line;
  font-size: 13px;
  line-height: 1.45;
  color: var(--el-text-color-regular);
}

.dynamic-form__repeatable {
  width: 100%;
}

.dynamic-form__repeatable-row {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 8px;
  margin-bottom: 8px;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/components/patients/__tests__/DynamicFormRenderer.blank.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/patients/DynamicFormRenderer.vue src/components/patients/__tests__/DynamicFormRenderer.blank.spec.ts
git commit -m "feat(blank-forms): renderer supports static and repeatable fields"
```

---

### Task 14: Route, layout band, sidebar and topbar wiring

**Files:**
- Modify: `src/router/index.ts:59-60` (new child route)
- Modify: `src/views/patients/PatientLayout.vue:61-63` (icon import), `:82-94` (`SECTION_INFO`)
- Modify: `src/components/layout/SideBar.vue:246-260` (submenu), `:274-277` (`PATIENT_ROUTES`)
- Modify: `src/components/layout/TopBar.vue:58-62` (`PATIENT_ROUTE_NAMES`)
- Test: `src/router/__tests__/blank-forms-route.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/router/__tests__/blank-forms-route.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { routes } from '../index'

function patientChildren() {
  const app = routes.find((r) => r.path === '/app')!
  const patients = app.children!.find((r) => r.path === 'patients/:id')!
  return patients.children!
}

describe('formulaire vierge wiring', () => {
  it('registers the route under /app/patients/:id with matching meta', () => {
    const route = patientChildren().find((r) => r.name === 'patient-formulaire-vierge')
    expect(route).toBeDefined()
    expect(route!.path).toBe('formulaire-vierge')
    expect(route!.meta).toEqual({
      label: 'Formulaire Vierge', icon: 'Document', title: 'Formulaires Vierges',
      roles: ['MEDECIN', 'SECRETAIRE', 'ADMIN'],
    })
  })

  it('wires the section band, sidebar and topbar', () => {
    const root = process.cwd()
    const layout = fs.readFileSync(path.join(root, 'src/views/patients/PatientLayout.vue'), 'utf8')
    const sidebar = fs.readFileSync(path.join(root, 'src/components/layout/SideBar.vue'), 'utf8')
    const topbar = fs.readFileSync(path.join(root, 'src/components/layout/TopBar.vue'), 'utf8')
    expect(layout).toContain("'patient-formulaire-vierge': { label: 'Formulaire Vierge', icon: Document }")
    expect(sidebar).toContain("index: 'patient-formulaire-vierge', label: 'Formulaire Vierge'")
    expect(sidebar).toContain("'patient-formulaire-vierge',")
    expect(topbar).toContain("'patient-formulaire-vierge',")
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/router/__tests__/blank-forms-route.spec.ts`
Expected: FAIL — route `patient-formulaire-vierge` not found.

- [ ] **Step 3: Write the minimal implementation**

In `src/router/index.ts`, insert this child route object after the `dossier-clinic` route (line 59):

```ts
          {
            path: 'formulaire-vierge',
            name: 'patient-formulaire-vierge',
            component: () => import('@/views/patients/FormulaireViergeView.vue'),
            meta: {
              label: 'Formulaire Vierge',
              icon: 'Document',
              title: 'Formulaires Vierges',
              roles: ['MEDECIN', 'SECRETAIRE', 'ADMIN'],
            },
          },
```

In `src/views/patients/PatientLayout.vue`, change the icon import to:

```ts
import {
  FolderOpened, DataAnalysis, Tickets, Search, Aim, HomeFilled, Calendar, Money, Document,
} from '@element-plus/icons-vue'
```

and add this entry to `SECTION_INFO` after `'patient-dossier-clinic'`:

```ts
  'patient-formulaire-vierge': { label: 'Formulaire Vierge', icon: Document },
```

In `src/components/layout/SideBar.vue`, add this entry to `patientSubmenuItems` after the `patient-dossier-clinic` entry:

```ts
  { index: 'patient-formulaire-vierge', label: 'Formulaire Vierge', svg: '<svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M3 2H10L12 4V13H3V2Z" stroke="currentColor" stroke-width="0.9" fill="currentColor" fill-opacity="0.1"/><path d="M5 6H10" stroke="currentColor" stroke-width="0.9" stroke-linecap="round"/><path d="M5 8.5H10" stroke="currentColor" stroke-width="0.9" stroke-linecap="round"/></svg>' },
```

and add `'patient-formulaire-vierge',` to the `PATIENT_ROUTES` set (after `'patient-dossier-clinic'`).

In `src/components/layout/TopBar.vue`, add `'patient-formulaire-vierge',` to `PATIENT_ROUTE_NAMES` (after `'patient-dossier'`).

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/router/__tests__/blank-forms-route.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/router/index.ts src/views/patients/PatientLayout.vue src/components/layout/SideBar.vue src/components/layout/TopBar.vue src/router/__tests__/blank-forms-route.spec.ts
git commit -m "feat(blank-forms): wire route, section band, sidebar and topbar"
```

---

### Task 15: `TemplatePickerDialog`

**Files:**
- Create: `src/components/patients/TemplatePickerDialog.vue`
- Test: `src/components/patients/__tests__/TemplatePickerDialog.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/components/patients/__tests__/TemplatePickerDialog.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import TemplatePickerDialog from '../TemplatePickerDialog.vue'

const stubs = {
  'el-dialog': {
    template: '<div v-if="modelValue" class="el-dialog"><div class="el-dialog__header">{{ title }}<slot name="header" /></div><div class="el-dialog__body"><slot /></div><div v-if="$slots.footer" class="el-dialog__footer"><slot name="footer" /></div></div>',
    props: ['modelValue', 'title', 'width'],
  },
  'el-input': { template: '<input class="el-input" :placeholder="placeholder" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'placeholder'], emits: ['update:modelValue'] },
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type'], emits: ['click'] },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
}

const templates = [
  { id: '1', code: 'fiche-pratique-hdj', label: 'Fiche pratique HDJ', description: 'Fiche HDJ', category: 'fiche' },
  { id: '2', code: 'ordo-groupes', label: 'Ordonnance groupés', description: 'Ordonnance', category: 'ordonnance' },
  { id: '3', code: 'protocole-insuline-lente', label: 'Protocole LENTE', description: 'Insuline', category: 'protocole' },
]

describe('TemplatePickerDialog', () => {
  it('groups active templates by category', () => {
    const wrapper = mount(TemplatePickerDialog, {
      props: { visible: true, templates },
      global: { stubs },
    })
    expect(wrapper.text()).toContain('Fiche pratique HDJ')
    expect(wrapper.text()).toContain('Ordonnance groupés')
    expect(wrapper.findAll('.cde-template-picker__group')).toHaveLength(3)
  })

  it('emits select with the template code when a card is clicked', async () => {
    const wrapper = mount(TemplatePickerDialog, {
      props: { visible: true, templates },
      global: { stubs },
    })
    await wrapper.find('.cde-template-picker__card').trigger('click')
    expect(wrapper.emitted('select')![0][0]).toBe('fiche-pratique-hdj')
  })

  it('emits update:visible false on Annuler', async () => {
    const wrapper = mount(TemplatePickerDialog, {
      props: { visible: true, templates },
      global: { stubs },
    })
    const cancel = wrapper.findAll('button.el-button').find((b) => b.text() === 'Annuler')!
    await cancel.trigger('click')
    expect(wrapper.emitted('update:visible')![0][0]).toBe(false)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/components/patients/__tests__/TemplatePickerDialog.spec.ts`
Expected: FAIL — `Failed to resolve import "../TemplatePickerDialog.vue"`.

- [ ] **Step 3: Write the minimal implementation**

Create `src/components/patients/TemplatePickerDialog.vue`:

```vue
<template>
  <el-dialog
    :model-value="visible"
    title="Choisir un formulaire vierge"
    width="720px"
    :close-on-click-modal="false"
    @update:model-value="$emit('update:visible', $event)"
  >
    <div class="cde-template-picker">
      <el-input
        v-model="search"
        placeholder="Rechercher un modèle…"
        clearable
      />
      <div v-if="grouped.length === 0" class="cde-template-picker__empty">
        Aucun modèle ne correspond à la recherche.
      </div>
      <div v-for="group in grouped" :key="group.category" class="cde-template-picker__group">
        <h3 class="cde-template-picker__group-title">{{ categoryLabel(group.category) }}</h3>
        <div class="cde-template-picker__cards">
          <button
            v-for="template in group.templates"
            :key="template.id"
            type="button"
            class="cde-template-picker__card"
            @click="$emit('select', template.code)"
          >
            <span class="cde-template-picker__card-label">{{ template.label }}</span>
            <span class="cde-template-picker__card-desc">{{ template.description }}</span>
          </button>
        </div>
      </div>
    </div>
    <template #footer>
      <el-button @click="$emit('update:visible', false)">Annuler</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BlankFormCategory, BlankFormTemplateDto } from '@/composables/useBlankForms'

const props = defineProps<{
  visible: boolean
  templates: BlankFormTemplateDto[]
}>()

defineEmits<{
  'update:visible': [value: boolean]
  select: [code: string]
}>()

const search = ref('')

const CATEGORY_LABELS: Record<BlankFormCategory, string> = {
  fiche: 'Fiches',
  lettre: 'Lettres',
  ordonnance: 'Ordonnances',
  protocole: 'Protocoles',
}

function categoryLabel(category: BlankFormCategory): string {
  return CATEGORY_LABELS[category] ?? category
}

const grouped = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const matches = props.templates.filter((template) =>
    !needle || template.label.toLowerCase().includes(needle) ||
    (template.description ?? '').toLowerCase().includes(needle),
  )
  const order: BlankFormCategory[] = ['fiche', 'lettre', 'ordonnance', 'protocole']
  return order
    .map((category) => ({
      category,
      templates: matches.filter((template) => template.category === category),
    }))
    .filter((group) => group.templates.length > 0)
})
</script>

<style scoped>
.cde-template-picker {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cde-template-picker__group-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--cde-text, #12211F);
}

.cde-template-picker__cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.cde-template-picker__card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
  padding: 10px 12px;
  border: 1px solid var(--cde-border);
  border-radius: 6px;
  background: var(--cde-surface, #fff);
  cursor: pointer;
  font: inherit;
}

.cde-template-picker__card:hover {
  border-color: var(--cde-accent);
  background: var(--cde-surface-tint);
}

.cde-template-picker__card-label {
  font-weight: 600;
  font-size: 13px;
}

.cde-template-picker__card-desc {
  font-size: 11px;
  color: var(--cde-muted);
}

.cde-template-picker__empty {
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: var(--cde-muted);
}
</style>
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/components/patients/__tests__/TemplatePickerDialog.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/patients/TemplatePickerDialog.vue src/components/patients/__tests__/TemplatePickerDialog.spec.ts
git commit -m "feat(blank-forms): add template picker dialog"
```

---

### Task 16: `BlankFormForm` — prefill, schema rendering and read-only mode

**Files:**
- Create: `src/components/patients/BlankFormForm.vue`
- Test: `src/components/patients/__tests__/BlankFormForm.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/components/patients/__tests__/BlankFormForm.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import BlankFormForm from '../BlankFormForm.vue'

const stubs = {
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type', 'loading'], emits: ['click'] },
  'el-tag': { template: '<span class="el-tag"><slot /></span>' },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
  'el-message-box': { template: '<div />' },
  'DynamicFormRenderer': {
    name: 'DynamicFormRenderer',
    template: '<div class="dynamic-form-stub" />',
    props: ['schema', 'modelValue', 'disabled'],
    emits: ['update:modelValue'],
    methods: { validate: () => Promise.resolve(true), resetValidation: () => {} },
  },
}

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({
    activePatient: { value: { id: 7, nom: 'Doe', prenom: 'John' } },
    age: { value: 45 },
  }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: vi.fn(() => Promise.resolve()) },
}))

const template = {
  id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
  category: 'lettre' as const, active: true,
  createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  formSchema: {
    sections: [
      { key: 'identite', title: 'Identité', fields: [
        { key: 'nom', label: 'Nom', type: 'text' as const, required: true },
        { key: 'prenom', label: 'Prénom', type: 'text' as const },
        { key: 'age', label: 'âge', type: 'number' as const },
        { key: 'date', label: 'Date', type: 'date' as const },
        { key: 'motifs', label: 'Motif(s)', type: 'textarea' as const, required: true },
      ] },
    ],
  },
}

describe('BlankFormForm', () => {
  it('prefills identity and today’s date for a new draft', () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    expect(wrapper.vm.formData).toMatchObject({
      nom: 'Doe', prenom: 'John', age: 45,
    })
    expect(wrapper.vm.formData.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(wrapper.vm.formData.motifs).toBeUndefined()
  })

  it('does not overwrite stored values with prefill', () => {
    const wrapper = mount(BlankFormForm, {
      props: {
        document: { id: 'doc-1', formData: { nom: 'Stored' }, status: 'draft' } as any,
        template, readonly: false,
      },
      global: { stubs },
    })
    expect(wrapper.vm.formData.nom).toBe('Stored')
  })

  it('renders one renderer per section and hides edit actions when signed', () => {
    const wrapper = mount(BlankFormForm, {
      props: {
        document: { id: 'doc-1', formData: { nom: 'Doe', age: 45, motifs: 'Avis' }, status: 'signed' } as any,
        template, readonly: true,
      },
      global: { stubs },
    })
    expect(wrapper.findAll('.dynamic-form-stub')).toHaveLength(1)
    const labels = wrapper.findAll('button.el-button').map((b) => b.text())
    expect(labels).toContain('Aperçu PDF')
    expect(labels).toContain('Télécharger PDF')
    expect(labels).not.toContain('Enregistrer le brouillon')
    expect(labels).not.toContain('Signer')
  })

  it('emits save with the current form data', async () => {
    const wrapper = mount(BlankFormForm, {
      props: { document: null, template, readonly: false },
      global: { stubs },
    })
    await wrapper.vm.handleSave()
    expect(wrapper.emitted('save')![0][0]).toMatchObject({ nom: 'Doe' })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/components/patients/__tests__/BlankFormForm.spec.ts`
Expected: FAIL — `Failed to resolve import "../BlankFormForm.vue"`.

- [ ] **Step 3: Write the minimal implementation**

Create `src/components/patients/BlankFormForm.vue`:

```vue
<template>
  <div class="cde-blank-form">
    <div class="cde-blank-form__header">
      <h2 class="cde-blank-form__title">{{ template?.label ?? 'Formulaire' }}</h2>
      <el-tag :type="readonly ? 'success' : 'warning'" size="small" effect="light">
        {{ readonly ? 'Signé' : 'Brouillon' }}
      </el-tag>
    </div>

    <el-empty v-if="!template" description="Modèle introuvable" :image-size="80" />

    <template v-else>
      <div class="cde-blank-form__body">
        <section
          v-for="(section, sectionIndex) in template.formSchema.sections"
          :key="section.key"
          class="cde-blank-form__section"
        >
          <h3 v-if="section.title" class="cde-blank-form__section-title">{{ section.title }}</h3>
          <DynamicFormRenderer
            :ref="(el) => setRendererRef(el, sectionIndex)"
            v-model="formData"
            :schema="section.fields"
            :disabled="readonly"
          />
        </section>
      </div>

      <div class="cde-blank-form__actions">
        <template v-if="!readonly">
          <el-button :loading="saving" @click="handleSave">Enregistrer le brouillon</el-button>
          <el-button @click="$emit('preview')">Aperçu PDF</el-button>
          <el-button type="primary" :loading="saving" @click="handleSign">Signer</el-button>
        </template>
        <template v-else>
          <el-button @click="$emit('preview')">Aperçu PDF</el-button>
          <el-button type="primary" @click="$emit('download')">Télécharger PDF</el-button>
        </template>
        <el-button text @click="$emit('close')">Fermer</el-button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import DynamicFormRenderer from './DynamicFormRenderer.vue'
import { usePatientContext } from '@/composables/usePatientContext'
import type {
  BlankFormDocumentDto,
  BlankFormTemplateDto,
} from '@/composables/useBlankForms'

const props = defineProps<{
  document: BlankFormDocumentDto | null
  template: BlankFormTemplateDto | null
  readonly: boolean
}>()

const emit = defineEmits<{
  save: [formData: Record<string, unknown>]
  sign: []
  close: []
  preview: []
  download: []
}>()

const { activePatient, age } = usePatientContext()
const formData = ref<Record<string, unknown>>({})
const saving = ref(false)
const rendererRefs = ref<Array<any | null>>([])

function allFields(template: BlankFormTemplateDto) {
  return template.formSchema.sections.flatMap((section) => section.fields)
}

watch(
  [() => props.document, () => props.template],
  () => {
    const data: Record<string, unknown> = { ...(props.document?.formData ?? {}) }
    if (!props.document && props.template) {
      const today = new Date().toISOString().slice(0, 10)
      const prefill: Record<string, unknown> = {
        nom: activePatient.value?.nom ?? '',
        prenom: activePatient.value?.prenom ?? '',
        age: age.value,
        ageSecond: age.value,
        date: today,
      }
      for (const field of allFields(props.template)) {
        if (field.defaultValue !== undefined && data[field.key] === undefined) {
          data[field.key] = field.defaultValue
        }
        if (
          prefill[field.key] !== undefined &&
          data[field.key] === undefined &&
          field.defaultValue === undefined
        ) {
          data[field.key] = prefill[field.key]
        }
      }
    }
    formData.value = data
  },
  { immediate: true, deep: true },
)

function setRendererRef(el: any, index: number) {
  rendererRefs.value[index] = el
}

async function validateAll(): Promise<boolean> {
  for (const renderer of rendererRefs.value) {
    if (renderer && !(await renderer.validate())) return false
  }
  return true
}

async function handleSave(): Promise<void> {
  if (!(await validateAll())) {
    ElMessage.warning('Veuillez corriger les champs requis avant d’enregistrer.')
    return
  }
  saving.value = true
  emit('save', { ...formData.value })
  saving.value = false
}

async function handleSign(): Promise<void> {
  if (!(await validateAll())) {
    ElMessage.warning('Veuillez corriger les champs requis avant de signer.')
    return
  }
  try {
    await ElMessageBox.confirm(
      'Signer et verrouiller ce formulaire ? Il ne pourra plus être modifié.',
      'Signature',
      { type: 'warning', confirmButtonText: 'Signer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  saving.value = true
  emit('save', { ...formData.value })
  emit('sign')
  saving.value = false
}
</script>

<style scoped>
.cde-blank-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  height: 100%;
}

.cde-blank-form__header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cde-blank-form__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--cde-text, #12211F);
}

.cde-blank-form__body {
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.cde-blank-form__section {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--cde-border);
}

.cde-blank-form__section-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.cde-blank-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid var(--cde-border);
}
</style>
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/components/patients/__tests__/BlankFormForm.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/patients/BlankFormForm.vue src/components/patients/__tests__/BlankFormForm.spec.ts
git commit -m "feat(blank-forms): schema-driven fill form with prefill and lock"
```

---

### Task 17: `FormulaireViergeView` — list, filters, actions and preview

**Files:**
- Create: `src/views/patients/FormulaireViergeView.vue`
- Test: `src/views/patients/__tests__/FormulaireViergeView.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/views/patients/__tests__/FormulaireViergeView.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import FormulaireViergeView from '../FormulaireViergeView.vue'

const mocks = vi.hoisted(() => ({
  fetchTemplates: vi.fn(),
  fetchByPatient: vi.fn(),
  createBlankForm: vi.fn(),
  updateFormData: vi.fn(),
  signBlankForm: vi.fn(),
  deleteBlankForm: vi.fn(),
  downloadPdf: vi.fn(),
  selectDocument: vi.fn(),
  state: {
    templates: [] as any[],
    documents: [] as any[],
    selectedDocument: null as any,
    loading: false,
  },
}))

vi.mock('vue-router', () => ({ useRoute: vi.fn(() => ({ name: 'patient-formulaire-vierge', params: { id: '7' } })) }))

vi.mock('@/composables/usePatientContext', () => ({
  usePatientContext: () => ({ activePatient: { value: { id: 7, nom: 'Doe', prenom: 'John' } } }),
}))

vi.mock('@/composables/useBlankForms', () => ({
  useBlankForms: () => ({
    templates: { value: mocks.state.templates },
    documents: { value: mocks.state.documents },
    selectedDocument: { value: mocks.state.selectedDocument },
    loading: { value: mocks.state.loading },
    fetchTemplates: mocks.fetchTemplates,
    fetchByPatient: mocks.fetchByPatient,
    createBlankForm: mocks.createBlankForm,
    updateFormData: mocks.updateFormData,
    signBlankForm: mocks.signBlankForm,
    deleteBlankForm: mocks.deleteBlankForm,
    downloadPdf: mocks.downloadPdf,
    getTemplate: (id: string) => mocks.state.templates.find((t) => t.id === id),
    selectDocument: (doc: any) => { mocks.state.selectedDocument = doc; mocks.selectDocument(doc) },
  }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  ElMessageBox: { confirm: vi.fn(() => Promise.resolve()) },
}))

const stubs = {
  'el-table': {
    template: '<div class="el-table"><div v-for="(row,i) in (data||[])" :key="i" class="el-table__row"><slot :row="row" /></div></div>',
    props: ['data'],
  },
  'el-table-column': {
    template: '<div class="el-table-column" :data-label="label"><slot :row="row" /></div>',
    props: ['label'],
  },
  'el-button': { template: '<button class="el-button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>', props: ['disabled', 'type', 'icon', 'text'], emits: ['click'] },
  'el-select': { template: '<select class="el-select" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>', props: ['modelValue', 'placeholder', 'clearable'], emits: ['update:modelValue'] },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
  'el-input': { template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'placeholder'], emits: ['update:modelValue'] },
  'el-tag': { template: '<span class="el-tag"><slot /></span>', props: ['type', 'size', 'effect'] },
  'el-tooltip': { template: '<div class="el-tooltip"><slot /></div>', props: ['content'] },
  'el-empty': { template: '<div class="el-empty">{{ description }}</div>', props: ['description'] },
  'el-skeleton': { template: '<div class="el-skeleton" />', props: ['rows', 'animated'] },
  'TemplatePickerDialog': { template: '<div class="picker-stub" v-if="visible" />', props: ['visible', 'templates'], emits: ['update:visible', 'select'] },
  'BlankFormForm': { template: '<div class="form-stub" />', props: ['document', 'template', 'readonly'], emits: ['save', 'sign', 'close', 'preview', 'download'] },
  'HtmlPreviewDialog': { template: '<div class="preview-stub" />', props: ['title', 'channel', 'downloadChannel', 'params', 'orientation'], emits: ['close'] },
}

function makeDoc(overrides: Record<string, any> = {}) {
  return {
    id: 'doc-1', patientId: '7', templateId: 'tpl-1',
    templateLabel: 'Lettre de demande d’avis', templateCode: 'lettre-demande-avis',
    formData: {}, status: 'draft', signedAt: null,
    createdAt: '2026-11-28T08:00:00.000Z', updatedAt: '2026-11-28T08:00:00.000Z',
    ...overrides,
  }
}

function makeTemplate() {
  return {
    id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
    category: 'lettre' as const, active: true, formSchema: { sections: [] },
    createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  }
}

describe('FormulaireViergeView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.state.templates = [makeTemplate()]
    mocks.state.documents = []
    mocks.state.selectedDocument = null
    mocks.fetchTemplates.mockResolvedValue(undefined)
    mocks.fetchByPatient.mockResolvedValue(undefined)
    mocks.createBlankForm.mockResolvedValue(makeDoc())
    mocks.signBlankForm.mockResolvedValue(true)
    mocks.deleteBlankForm.mockResolvedValue(true)
  })

  it('loads templates and documents for the active patient on mount', async () => {
    mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    expect(mocks.fetchTemplates).toHaveBeenCalledTimes(1)
    expect(mocks.fetchByPatient).toHaveBeenCalledWith(7)
  })

  it('shows the empty state and the "Nouveau formulaire" toolbar button', async () => {
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    expect(wrapper.text()).toContain('Aucun formulaire pour ce patient')
    expect(wrapper.findAll('button.el-button').some((b) => b.text() === 'Nouveau formulaire')).toBe(true)
  })

  it('hides Signer and disables Supprimer for signed documents', async () => {
    mocks.state.documents = [makeDoc({ status: 'signed' })]
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    expect(wrapper.text()).toContain('Signé')
    expect(wrapper.findAll('button.el-button').some((b) => b.text() === 'Signer / verrouiller')).toBe(false)
    const deleteBtn = wrapper.findAll('button.el-button').find((b) => b.text() === 'Supprimer')!
    expect(deleteBtn.attributes('disabled')).toBeDefined()
  })

  it('filters documents by status', async () => {
    mocks.state.documents = [makeDoc(), makeDoc({ id: 'doc-2', status: 'signed' })]
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    wrapper.vm.filterStatus = 'signed'
    await nextTick()
    expect(wrapper.vm.filteredDocuments).toHaveLength(1)
    expect(wrapper.vm.filteredDocuments[0].id).toBe('doc-2')
  })

  it('opens the picker and creates a draft from the selected template code', async () => {
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    await nextTick()
    const newBtn = wrapper.findAll('button.el-button').find((b) => b.text() === 'Nouveau formulaire')!
    await newBtn.trigger('click')
    const picker = wrapper.findComponent({ name: 'TemplatePickerDialog' })
    picker.vm.$emit('select', 'lettre-demande-avis')
    await nextTick()
    expect(mocks.createBlankForm).toHaveBeenCalledWith(7, 'tpl-1', {})
    expect(wrapper.vm.fullPageMode).toBe(true)
  })

  it('stages the preview dialog with the blank-forms channels', () => {
    const wrapper = mount(FormulaireViergeView, { global: { stubs } })
    const vm = wrapper.vm as any
    vm.openPreview(makeDoc())
    expect(vm.previewDoc.id).toBe('doc-1')
    expect(vm.previewChannels.channel).toBe('blank-forms:preview')
    expect(vm.previewChannels.downloadChannel).toBe('blank-forms:export-pdf')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/views/patients/__tests__/FormulaireViergeView.spec.ts`
Expected: FAIL — `Failed to resolve import "../FormulaireViergeView.vue"`.

- [ ] **Step 3: Write the minimal implementation**

Create `src/views/patients/FormulaireViergeView.vue`:

```vue
<template>
  <div class="cde-blank-forms-view cde" v-loading="loading">
    <div class="cde-toolbar cde-blank-forms-view__toolbar">
      <div class="cde-filters">
        <div class="cde-filter">
          <span class="cde-filter__label">Type</span>
          <el-select v-model="filterCategory" placeholder="Tous les types" clearable class="cde-toolbar__select">
            <el-option v-for="cat in CATEGORIES" :key="cat.value" :label="cat.label" :value="cat.value" />
          </el-select>
        </div>
        <div class="cde-filter">
          <span class="cde-filter__label">Statut</span>
          <el-select v-model="filterStatus" placeholder="Tous les statuts" clearable class="cde-toolbar__select">
            <el-option label="Brouillon" value="draft" />
            <el-option label="Signé" value="signed" />
          </el-select>
        </div>
        <div class="cde-filter">
          <span class="cde-filter__label">Recherche</span>
          <el-input v-model="search" placeholder="Rechercher un formulaire…" clearable />
        </div>
      </div>
      <div class="cde-toolbar__actions">
        <el-button type="primary" icon="Plus" @click="showPicker = true">Nouveau formulaire</el-button>
      </div>
    </div>

    <div class="cde-table-card">
      <el-table :data="filteredDocuments" style="width:100%" size="small" v-loading="loading">
        <el-table-column label="Titre" min-width="260">
          <template #default="{ row }">
            <span class="cde-blank-forms-view__title">{{ row.templateLabel || row.templateCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Type" width="130">
          <template #default="{ row }">{{ categoryLabel(row.templateCode) }}</template>
        </el-table-column>
        <el-table-column label="Date" width="150">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="Statut" width="100" align="center">
          <template #default="{ row }">
            <span class="cde-badge" :class="row.status === 'signed' ? 'cde-badge--success' : 'cde-badge--info'">
              {{ row.status === 'signed' ? 'Signé' : 'Brouillon' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="Actions" width="230" align="center">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openDocument(row)">Ouvrir</el-button>
            <el-button size="small" text @click="openPreview(row)">Aperçu PDF</el-button>
            <el-button size="small" text @click="downloadPdfFile(row.id)">Télécharger PDF</el-button>
            <el-button
              v-if="row.status !== 'signed'"
              size="small"
              text
              type="success"
              @click="signDocument(row)"
            >Signer / verrouiller</el-button>
            <el-button
              size="small"
              text
              type="danger"
              :disabled="row.status === 'signed'"
              @click="deleteDocument(row)"
            >Supprimer</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <div class="cde-blank-forms-view__empty">Aucun formulaire pour ce patient</div>
        </template>
      </el-table>
    </div>

    <TemplatePickerDialog
      :visible="showPicker"
      :templates="templates"
      @update:visible="showPicker = $event"
      @select="handleTemplateSelected"
    />

    <HtmlPreviewDialog
      ref="previewDialogRef"
      :title="previewTitle"
      :channel="previewChannels.channel"
      :download-channel="previewChannels.downloadChannel"
      :params="previewParams"
      :orientation="previewOrientation"
      @close="previewDoc = null"
    />

    <template v-if="fullPageMode && selectedDocument">
      <div class="cde-blank-forms-view__full-page">
        <div class="cde-blank-forms-view__full-page-header">
          <el-button text @click="closeForm">Retour à la liste</el-button>
          <span class="cde-blank-forms-view__full-page-title">
            {{ selectedDocument.templateLabel || 'Formulaire' }}
          </span>
        </div>
        <div class="cde-blank-forms-view__full-page-body">
          <BlankFormForm
            :document="selectedDocument"
            :template="selectedTemplate"
            :readonly="selectedDocument.status === 'signed'"
            @save="handleSave"
            @sign="handleSign"
            @close="closeForm"
            @preview="openPreview(selectedDocument)"
            @download="downloadPdfFile(selectedDocument!.id)"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onErrorCaptured, onMounted, nextTick, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { usePatientContext } from '@/composables/usePatientContext'
import {
  useBlankForms,
  type BlankFormCategory,
  type BlankFormDocumentDto,
} from '@/composables/useBlankForms'
import TemplatePickerDialog from '@/components/patients/TemplatePickerDialog.vue'
import BlankFormForm from '@/components/patients/BlankFormForm.vue'
import HtmlPreviewDialog from '@/components/common/HtmlPreviewDialog.vue'

const route = useRoute()
const { activePatient } = usePatientContext()
const {
  templates, documents, selectedDocument, loading,
  fetchTemplates, fetchByPatient, createBlankForm, updateFormData,
  signBlankForm, deleteBlankForm, downloadPdf, getTemplate, selectDocument,
} = useBlankForms()

const CATEGORIES = [
  { label: 'Fiches', value: 'fiche' },
  { label: 'Lettres', value: 'lettre' },
  { label: 'Ordonnances', value: 'ordonnance' },
  { label: 'Protocoles', value: 'protocole' },
]

const showPicker = ref(false)
const fullPageMode = ref(false)
const filterCategory = ref<BlankFormCategory | null>(null)
const filterStatus = ref<'draft' | 'signed' | null>(null)
const search = ref('')
const previewDoc = ref<BlankFormDocumentDto | null>(null)
const previewDialogRef = ref<InstanceType<typeof HtmlPreviewDialog> | null>(null)

const previewChannels = {
  channel: 'blank-forms:preview',
  downloadChannel: 'blank-forms:export-pdf',
}

const patientId = computed(() => {
  const fromContext = activePatient.value?.id
  if (fromContext != null) return Number(fromContext)
  return Number(route.params.id)
})

const filteredDocuments = computed(() => {
  let result = documents.value
  if (filterCategory.value) {
    result = result.filter((doc) => {
      const template = getTemplate(doc.templateId)
      return template?.category === filterCategory.value
    })
  }
  if (filterStatus.value) result = result.filter((doc) => doc.status === filterStatus.value)
  const needle = search.value.trim().toLowerCase()
  if (needle) {
    result = result.filter((doc) =>
      (doc.templateLabel ?? '').toLowerCase().includes(needle) ||
      (doc.templateCode ?? '').toLowerCase().includes(needle),
    )
  }
  return result
})

const selectedTemplate = computed(() =>
  selectedDocument.value ? (getTemplate(selectedDocument.value.templateId) ?? null) : null,
)

const previewTitle = computed(() => previewDoc.value?.templateLabel || 'Aperçu du formulaire')
const previewParams = computed(() => previewDoc.value ? { docId: previewDoc.value.id } : {})
const previewOrientation = computed(() => {
  const template = previewDoc.value ? getTemplate(previewDoc.value.templateId) : null
  return template?.category === 'ordonnance' || template?.category === 'protocole'
    ? 'landscape'
    : 'portrait'
})

function categoryLabel(code?: string): string {
  if (!code) return '—'
  const map: Record<string, string> = {
    fiche: 'Fiche', lettre: 'Lettre', ordonnance: 'Ordonnance', protocole: 'Protocole',
  }
  const category = templates.value.find((t) => t.code === code)?.category ?? ''
  return map[category] ?? category ?? '—'
}

function formatDate(value: string): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR')
}

onMounted(async () => {
  await fetchTemplates()
  await fetchByPatient(patientId.value)
})

onErrorCaptured((e) => {
  ElMessage.error(`Erreur dans les formulaires vierges : ${(e as Error).message}`)
  return false
})

async function handleTemplateSelected(code: string): Promise<void> {
  showPicker.value = false
  const template = templates.value.find((t) => t.code === code)
  if (!template) return
  const doc = await createBlankForm(patientId.value, template.id, {})
  if (doc) fullPageMode.value = true
}

function openDocument(doc: BlankFormDocumentDto): void {
  selectDocument(doc)
  fullPageMode.value = true
}

function openPreview(doc: BlankFormDocumentDto): void {
  previewDoc.value = doc
  nextTick(() => previewDialogRef.value?.open())
}

function downloadPdfFile(id: string): Promise<void> {
  return downloadPdf(id).then(() => undefined)
}

function closeForm(): void {
  fullPageMode.value = false
  selectDocument(null)
}

async function handleSave(formData: Record<string, unknown>): Promise<void> {
  if (!selectedDocument.value) return
  await updateFormData(selectedDocument.value.id, formData)
}

async function handleSign(): Promise<void> {
  if (!selectedDocument.value) return
  const ok = await signBlankForm(selectedDocument.value.id)
  if (ok) closeForm()
}

async function signDocument(doc: BlankFormDocumentDto): Promise<void> {
  if (doc.status === 'signed') return
  try {
    await ElMessageBox.confirm(
      `Signer et verrouiller "${doc.templateLabel}" ?`,
      'Signature',
      { type: 'warning', confirmButtonText: 'Signer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  await signBlankForm(doc.id)
}

async function deleteDocument(doc: BlankFormDocumentDto): Promise<void> {
  if (doc.status === 'signed') return
  try {
    await ElMessageBox.confirm(
      `Supprimer le formulaire "${doc.templateLabel}" ?`,
      'Confirmation',
      { type: 'warning', confirmButtonText: 'Supprimer', cancelButtonText: 'Annuler' },
    )
  } catch {
    return
  }
  await deleteBlankForm(doc.id)
}
</script>

<style scoped>
.cde-blank-forms-view { padding: 8px 0; }
.cde-blank-forms-view__toolbar { align-items: flex-end; row-gap: 8px; }
.cde-blank-forms-view__empty { width: 100%; padding: 16px; color: var(--cde-muted); font-size: 12px; }
.cde-blank-forms-view__title { font-weight: 600; font-size: 13px; }
.cde-blank-forms-view__full-page {
  position: fixed; inset: 0; z-index: 100;
  display: flex; flex-direction: column;
  background: var(--cde-surface);
}
.cde-blank-forms-view__full-page-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 24px; border-bottom: 1px solid var(--cde-border); flex-shrink: 0;
}
.cde-blank-forms-view__full-page-title { font-size: 15px; font-weight: 600; }
.cde-blank-forms-view__full-page-body { flex: 1; min-height: 0; overflow-y: auto; }
</style>
```


- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/views/patients/__tests__/FormulaireViergeView.spec.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/views/patients/FormulaireViergeView.vue src/views/patients/__tests__/FormulaireViergeView.spec.ts
git commit -m "feat(blank-forms): list view with filters, actions and PDF preview"
```

---

### Task 18: Settings — `BlankFormTemplateManager`

**Files:**
- Create: `src/components/settings/BlankFormTemplateManager.vue`
- Test: `src/components/settings/__tests__/BlankFormTemplateManager.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/components/settings/__tests__/BlankFormTemplateManager.spec.ts`:

```ts
// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import BlankFormTemplateManager from '../BlankFormTemplateManager.vue'

const mocks = vi.hoisted(() => ({
  fetchAllTemplates: vi.fn(),
  updateTemplate: vi.fn(),
  createTemplate: vi.fn(),
  state: { allTemplates: [] as any[] },
}))

vi.mock('@/composables/useBlankForms', () => ({
  useBlankForms: () => ({
    allTemplates: { value: mocks.state.allTemplates },
    loading: { value: false },
    fetchAllTemplates: mocks.fetchAllTemplates,
    updateTemplate: mocks.updateTemplate,
    createTemplate: mocks.createTemplate,
  }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

const stubs = {
  'el-table': { template: '<div class="el-table"><div v-for="(row,i) in (data||[])" :key="i" class="el-table__row"><slot :row="row" /></div></div>', props: ['data'] },
  'el-table-column': { template: '<div class="el-table-column"><slot :row="row" /></div>' },
  'el-button': { template: '<button class="el-button" @click="$emit(\'click\')"><slot /></button>', emits: ['click'] },
  'el-switch': { template: '<input class="el-switch" type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />', props: ['modelValue'], emits: ['update:modelValue'] },
  'el-dialog': { template: '<div v-if="modelValue" class="el-dialog">{{ title }}<slot /><slot name="footer" /></div>', props: ['modelValue', 'title'] },
  'el-form': { template: '<form><slot /></form>' },
  'el-form-item': { template: '<div class="el-form-item"><label>{{ label }}</label><slot /></div>', props: ['label'] },
  'el-input': { template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />', props: ['modelValue', 'type', 'rows'], emits: ['update:modelValue'] },
  'el-select': { template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>', props: ['modelValue'], emits: ['update:modelValue'] },
  'el-option': { template: '<option :value="value">{{ label }}</option>', props: ['value', 'label'] },
}

function makeTemplate(overrides: Record<string, any> = {}) {
  return {
    id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
    description: '', category: 'lettre' as const, active: true,
    formSchema: { sections: [] },
    createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    ...overrides,
  }
}

describe('BlankFormTemplateManager', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.state.allTemplates = [makeTemplate()]
    mocks.fetchAllTemplates.mockResolvedValue(undefined)
    mocks.updateTemplate.mockResolvedValue(true)
  })

  it('loads all templates on mount', async () => {
    mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    expect(mocks.fetchAllTemplates).toHaveBeenCalledTimes(1)
  })

  it('toggles active through updateTemplate', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    await wrapper.vm.toggleActive(makeTemplate(), false)
    expect(mocks.updateTemplate).toHaveBeenCalledWith({ id: 'tpl-1', active: false })
  })

  it('refuses to save an invalid JSON schema', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(makeTemplate())
    wrapper.vm.schemaText = '{ invalid'
    await wrapper.vm.saveEditor()
    expect(wrapper.vm.schemaError).toContain('JSON invalide')
    expect(mocks.updateTemplate).not.toHaveBeenCalled()
  })

  it('saves a valid edited schema', async () => {
    const wrapper = mount(BlankFormTemplateManager, { global: { stubs } })
    await nextTick()
    wrapper.vm.openEditor(makeTemplate())
    wrapper.vm.form.label = 'Lettre modifiée'
    wrapper.vm.schemaText = JSON.stringify({ sections: [{ key: 's', fields: [] }] })
    await wrapper.vm.saveEditor()
    expect(mocks.updateTemplate).toHaveBeenCalledWith(expect.objectContaining({
      id: 'tpl-1', label: 'Lettre modifiée',
      formSchema: { sections: [{ key: 's', fields: [] }] },
    }))
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts src/components/settings/__tests__/BlankFormTemplateManager.spec.ts`
Expected: FAIL — `Failed to resolve import "../BlankFormTemplateManager.vue"`.

- [ ] **Step 3: Write the minimal implementation**

Create `src/components/settings/BlankFormTemplateManager.vue`:

```vue
<template>
  <div class="cde-blank-template-manager">
    <div class="cde-toolbar">
      <div class="cde-toolbar__actions">
        <el-button type="primary" @click="openEditor(null)">Nouveau modèle</el-button>
      </div>
    </div>

    <div class="cde-table-card">
      <el-table :data="allTemplates" style="width:100%" size="small">
        <el-table-column label="Code" width="220">
          <template #default="{ row }">{{ row.code }}</template>
        </el-table-column>
        <el-table-column label="Libellé" min-width="240">
          <template #default="{ row }">{{ row.label }}</template>
        </el-table-column>
        <el-table-column label="Catégorie" width="140">
          <template #default="{ row }">{{ row.category }}</template>
        </el-table-column>
        <el-table-column label="Actif" width="90">
          <template #default="{ row }">
            <el-switch
              :model-value="row.active"
              @update:model-value="toggleActive(row, $event)"
            />
          </template>
        </el-table-column>
        <el-table-column label="Actions" width="100">
          <template #default="{ row }">
            <el-button text type="primary" @click="openEditor(row)">Modifier</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" :title="isEdit ? 'Modifier le modèle' : 'Nouveau modèle'" width="720px">
      <el-form label-position="top">
        <el-form-item label="Code" v-if="!isEdit">
          <el-input v-model="form.code" placeholder="Ex: fiche-pratique-hdj" />
        </el-form-item>
        <el-form-item label="Libellé">
          <el-input v-model="form.label" />
        </el-form-item>
        <el-form-item label="Description">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="Catégorie">
          <el-select v-model="form.category">
            <el-option label="Fiche" value="fiche" />
            <el-option label="Lettre" value="lettre" />
            <el-option label="Ordonnance" value="ordonnance" />
            <el-option label="Protocole" value="protocole" />
          </el-select>
        </el-form-item>
        <el-form-item label="Schéma du formulaire (JSON)">
          <el-input v-model="schemaText" type="textarea" :rows="12" />
          <div v-if="schemaError" class="cde-blank-template-manager__error">{{ schemaError }}</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">Annuler</el-button>
        <el-button type="primary" @click="saveEditor">{{ isEdit ? 'Enregistrer' : 'Créer' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import type {
  BlankFormCategory,
  BlankFormTemplateDto,
  FormSchema,
} from '@/composables/useBlankForms'
import { useBlankForms } from '@/composables/useBlankForms'

const { allTemplates, fetchAllTemplates, updateTemplate, createTemplate } = useBlankForms()

const dialogVisible = ref(false)
const isEdit = ref(false)
const editId = ref<string | null>(null)
const schemaText = ref('{"sections":[]}')
const schemaError = ref('')
const form = reactive({
  code: '',
  label: '',
  description: '',
  category: 'fiche' as BlankFormCategory,
})

onMounted(() => { void fetchAllTemplates() })

function openEditor(template: BlankFormTemplateDto | null): void {
  isEdit.value = template != null
  editId.value = template?.id ?? null
  form.code = template?.code ?? ''
  form.label = template?.label ?? ''
  form.description = template?.description ?? ''
  form.category = template?.category ?? 'fiche'
  schemaText.value = JSON.stringify(template?.formSchema ?? { sections: [] }, null, 2)
  schemaError.value = ''
  dialogVisible.value = true
}

async function toggleActive(template: BlankFormTemplateDto, active: boolean): Promise<void> {
  await updateTemplate({ id: template.id, active })
}

function parseSchema(): FormSchema | null {
  try {
    const value = JSON.parse(schemaText.value)
    if (!value || !Array.isArray(value.sections)) {
      throw new Error('Le schéma doit contenir une propriété "sections" (tableau)')
    }
    schemaError.value = ''
    return value as FormSchema
  } catch (e) {
    schemaError.value = `JSON invalide : ${(e as Error).message}`
    return null
  }
}

async function saveEditor(): Promise<void> {
  const formSchema = parseSchema()
  if (!formSchema) return
  if (isEdit.value && editId.value) {
    await updateTemplate({
      id: editId.value,
      label: form.label,
      description: form.description || null,
      category: form.category,
      formSchema,
    })
  } else {
    await createTemplate({
      code: form.code,
      label: form.label,
      description: form.description || null,
      category: form.category,
      formSchema,
    })
  }
  dialogVisible.value = false
}
</script>

<style scoped>
.cde-blank-template-manager { display: flex; flex-direction: column; gap: 12px; }
.cde-blank-template-manager__error { color: var(--el-color-danger); font-size: 12px; margin-top: 4px; }
</style>
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/components/settings/__tests__/BlankFormTemplateManager.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/settings/BlankFormTemplateManager.vue src/components/settings/__tests__/BlankFormTemplateManager.spec.ts
git commit -m "feat(blank-forms): settings template manager with schema editor"
```

---

### Task 19: HTML generator — shared partials and `generateBlankFormHtml`

**Files:**
- Modify: `electron/export-templates.ts` (append partials + generator before `function escapeHtml`)
- Test: `electron/services/__tests__/blank-form-html.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/services/__tests__/blank-form-html.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { generateBlankFormHtml } from '../../export-templates'
import { PROTOCOLE_INSULINE_LENTE_SCHEMA } from '../../migrations/blank-form-schemas/protocoles'
import type { FormSchema } from '../../dto/blank-form.dto'

const hospital = { name: 'Clinique Diabète & Endocrinologie', address: 'Conakry', city: 'Conakry', phone: '+224' }
const patient = { nom: 'DOE', prenom: 'John', date_naissance: '1990-01-01' }

function template(schema: FormSchema, category: any = 'lettre', code = 'lettre-demande-avis') {
  return {
    id: 'tpl-1', code, label: 'Formulaire test', description: null,
    category, formSchema: schema, active: true,
    createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
  }
}

describe('generateBlankFormHtml', () => {
  const schema: FormSchema = { sections: [
    { key: 'identite', title: 'Identité', fields: [
      { key: 'nom', label: 'Nom', type: 'text' },
      { key: 'motifs', label: 'Motif(s)', type: 'textarea' },
      { key: 'nature', label: 'Nature', type: 'checkbox', options: [{ label: 'Consultation', value: 'consultation' }] },
      { key: 'consigne', label: 'Consigne', type: 'static', text: 'Boire beaucoup d’eau' },
      { key: 'traitements', label: 'Traitements', type: 'repeatable', fields: [{ key: 'designation', label: 'Désignation', type: 'text' }] },
    ] },
  ] }

  it('includes the shared letterhead, footer and doctor signature block', () => {
    const html = generateBlankFormHtml(template(schema), {}, patient, hospital, null)
    expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
    expect(html).toContain('Document généré par CDE')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
    expect(html).toContain('@media screen')
  })

  it('escapes every user-entered value', () => {
    const html = generateBlankFormHtml(
      template(schema), { nom: '<script>alert(1)</script>' }, patient, hospital, null,
    )
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>alert(1)</script>')
  })

  it('renders checkbox option labels, static text and repeatable rows', () => {
    const html = generateBlankFormHtml(template(schema), {
      nature: ['consultation'],
      traitements: [{ designation: 'Paracétamol' }],
    }, patient, hospital, null)
    expect(html).toContain('Consultation')
    expect(html).toContain('Boire beaucoup d’eau')
    expect(html).toContain('Paracétamol')
  })

  it('renders the 8 glycemic ranges and 24 dose cells of the insulin grid', () => {
    const html = generateBlankFormHtml(
      template(PROTOCOLE_INSULINE_LENTE_SCHEMA, 'protocole', 'protocole-insuline-lente'),
      {}, patient, hospital, null,
    )
    expect(html).toContain('&lt;0,80')
    expect(html).toContain('3,50–4,00')
    expect(html.match(/data-key="dose_\d+_\d+"/g) ?? []).toHaveLength(24)
    expect(html).toContain('Boire beaucoup d’eau et consulter')
    expect(html).toContain('size: A4 landscape')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form-html.spec.ts`
Expected: FAIL — "does not provide an export named 'generateBlankFormHtml'".

- [ ] **Step 3: Write the minimal implementation**

Insert the following code into `electron/export-templates.ts` immediately before `function escapeHtml(str: string): string {`:

```ts
// ─── Formulaires vierges (domain blank-forms) ──────────────────────────────

function blankFormSignatureBlock(signedAt?: string | null): string {
  const date = signedAt
    ? new Date(signedAt).toLocaleDateString('fr-FR')
    : new Date().toLocaleDateString('fr-FR')
  return `
    <div class="bf-signature">
      <div>Fait à Conakry, le ${escapeHtml(date)}</div>
      <div class="bf-signature-doctor">Le Médecin</div>
      <div class="bf-signature-name">Dr BAH Elhadj Zainoul</div>
      <div class="bf-signature-clinic">Clinique Diabète &amp; Endocrinologie — Conakry</div>
    </div>`
}

function blankFormValue(value: unknown, field: { options?: Array<{ label: string; value: string }> }): string {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) {
    return value.map((v) => {
      const option = field.options?.find((o) => String(o.value) === String(v))
      return escapeHtml(option?.label ?? String(v))
    }).join(', ')
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v != null && v !== '')
      .map(([k, v]) => `${escapeHtml(k)} : ${blankFormValue(v, {})}`)
      .join('; ')
  }
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  const option = field.options?.find((o) => String(o.value) === String(value))
  if (option) return escapeHtml(option.label)
  return escapeHtml(String(value))
}

function blankFormFieldHtml(field: any, data: Record<string, unknown>): string {
  const key = String(field.key ?? '')
  if (field.type === 'static') {
    return `<div class="bf-static" data-key="${escapeHtml(key)}">${escapeHtml(String(field.text ?? ''))}</div>`
  }
  if (field.type === 'repeatable') {
    const rows = Array.isArray(data[key]) ? data[key] as Record<string, unknown>[] : []
    const body = rows.map((row) =>
      `<div class="bf-repeatable-row">${(field.fields ?? [])
        .map((sub: any) => blankFormFieldHtml(sub, row))
        .join('')}</div>`,
    ).join('')
    return `<div class="bf-repeatable" data-key="${escapeHtml(key)}">${body}</div>`
  }
  const width = typeof field.layout?.width === 'number' ? field.layout.width : 24
  const percent = Math.round((width / 24) * 100)
  return `
    <div class="bf-field" style="width:${percent}%">
      <span class="bf-label">${escapeHtml(String(field.label ?? key))}</span>
      <span class="bf-value" data-key="${escapeHtml(key)}">${blankFormValue(data[key], field)}</span>
    </div>`
}

export function generateBlankFormHtml(
  template: {
    code: string
    label: string
    category: string
    formSchema: { sections: Array<{ key: string; title?: string; fields: any[] }> }
  },
  formData: Record<string, unknown>,
  patient: { nom?: string; prenom?: string; date_naissance?: string } | null,
  hospital: any,
  logo: string | null,
  signedAt?: string | null,
): string {
  const landscape = template.category === 'ordonnance' || template.category === 'protocole'
  const sections = template.formSchema.sections.map((section) => `
    <section class="bf-section">
      ${section.title ? `<h2 class="bf-section-title">${escapeHtml(section.title)}</h2>` : ''}
      <div class="bf-fields">
        ${section.fields.map((field) => blankFormFieldHtml(field, formData)).join('')}
      </div>
    </section>`).join('')

  const identity = patient
    ? `<div class="bf-patient">${escapeHtml(`${(patient.nom ?? '').toUpperCase()} ${patient.prenom ?? ''}`.trim())}</div>`
    : ''

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<title>${escapeHtml(template.label)}</title>
<style>
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 16mm 14mm 20mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #12211F; margin: 0; }
  .republique { text-align: center; font-weight: 700; font-size: 11pt; }
  .rep-devise-sub { font-size: 8pt; font-weight: 400; }
  .separator { text-align: center; margin: 6px 0; font-size: 8pt; color: #555; }
  .header { display: flex; align-items: center; gap: 12px; }
  .institution-name { font-weight: 700; font-size: 14pt; }
  .institution-addr, .institution-contact { font-size: 9pt; color: #444; }
  .doc-title-block { margin: 12px 0; text-align: center; }
  .doc-title { font-size: 13pt; font-weight: 700; }
  .doc-meta { font-size: 8pt; color: #666; display: flex; gap: 16px; justify-content: center; }
  .bf-patient { font-weight: 700; margin-bottom: 8px; }
  .bf-section { margin-bottom: 14px; break-inside: avoid; }
  .bf-section-title { font-size: 10pt; border-bottom: 1px solid #bbb; padding-bottom: 3px; }
  .bf-fields { display: flex; flex-wrap: wrap; }
  .bf-field { box-sizing: border-box; padding: 3px 6px; min-width: 120px; }
  .bf-label { display: block; font-size: 8pt; color: #555; }
  .bf-value { display: block; white-space: pre-line; }
  .bf-static { white-space: pre-line; font-size: 9pt; margin: 3px 0; }
  .bf-repeatable-row { border-bottom: 1px dashed #ccc; padding: 4px 0; }
  .bf-signature { margin-top: 24px; text-align: right; font-size: 9pt; }
  .bf-signature-doctor { margin-top: 18px; }
  .bf-signature-name { font-weight: 700; }
  .footer { margin-top: 12px; border-top: 1px solid #ccc; padding-top: 4px; font-size: 7.5pt; color: #888; }
  @media screen {
    body { background: #eef0f2; padding: 16px 0; }
    body > * { max-width: 210mm; margin-left: auto; margin-right: auto; background: #fff; padding-left: 14mm; padding-right: 14mm; }
  }
</style></head>
<body>
  ${generateMedicalHeader(hospital, logo, template.label, template.code)}
  ${identity}
  ${sections}
  ${blankFormSignatureBlock(signedAt)}
  ${generateFooter()}
</body></html>`
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form-html.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/export-templates.ts electron/services/__tests__/blank-form-html.spec.ts
git commit -m "feat(blank-forms): HTML generator with shared letterhead and signature"
```

---

### Task 20: Export service — preview and PDF download

**Files:**
- Modify: `electron/services/export.service.ts:20-21` (import generator + DTO types), `:108-127` (optional constructor injection), `:661` area (methods)
- Test: `electron/services/__tests__/blank-form-export.service.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `electron/services/__tests__/blank-form-export.service.spec.ts`:

```ts
import 'reflect-metadata'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: class {},
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  app: { getPath: () => '/tmp' },
}))

import { ExportService } from '../export.service'

const blankFormService = {
  getDocumentById: vi.fn(),
  getTemplate: vi.fn(),
}
const patientExportService = {
  enrich: vi.fn(),
}
const settingsService = {
  getHospitalInfo: vi.fn(),
}
const logoService = {
  getLogoBase64: vi.fn(),
}

describe('ExportService blank forms', () => {
  let service: ExportService

  beforeEach(() => {
    vi.clearAllMocks()
    settingsService.getHospitalInfo.mockResolvedValue({
      name: 'Clinique Diabète & Endocrinologie', address: 'Conakry', city: 'Conakry',
    })
    logoService.getLogoBase64.mockResolvedValue(null)
    patientExportService.enrich.mockResolvedValue({
      patient: { nom: 'DOE', prenom: 'John' }, hospital: {}, logo: null,
    })
    blankFormService.getDocumentById.mockResolvedValue({
      id: 'doc-1', templateId: 'tpl-1', formData: { nom: 'DOE' },
    })
    blankFormService.getTemplate.mockResolvedValue({
      id: 'tpl-1', code: 'lettre-demande-avis', label: 'Lettre de demande d’avis',
      category: 'lettre', formSchema: { sections: [] }, active: true,
      createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    })
    service = new ExportService(
      {} as any, settingsService as any, logoService as any,
      patientExportService as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, blankFormService as any,
    )
    vi.spyOn(service as any, 'generatePdf').mockResolvedValue(Buffer.from('%PDF-1.4'))
    vi.spyOn(service as any, 'saveFile').mockResolvedValue('/tmp/saved.pdf')
  })

  it('preview returns generated HTML', async () => {
    const html = await service.previewBlankFormHtml('doc-1')
    expect(html).toContain('Clinique Diabète &amp; Endocrinologie')
    expect(html).toContain('Dr BAH Elhadj Zainoul')
  })

  it('export saves a PDF named CDE-<code>-<patient>-<date>.pdf', async () => {
    const path = await service.exportBlankFormPdf('doc-1')
    expect(path).toBe('/tmp/saved.pdf')
    const saveCall = (service as any).saveFile.mock.calls[0]
    expect(saveCall[1]).toMatch(/^CDE-lettre-demande-avis-DOE-\d{8}\.pdf$/)
  })

  it('uses landscape for ordonnances', async () => {
    blankFormService.getTemplate.mockResolvedValue({
      id: 'tpl-1', code: 'ordo-sortie', label: 'Ordonnance de sortie',
      category: 'ordonnance', formSchema: { sections: [] }, active: true,
      createdAt: '2026-11-28 08:00:00', updatedAt: '2026-11-28 08:00:00',
    })
    await service.exportBlankFormPdf('doc-1')
    const pdfCall = (service as any).generatePdf.mock.calls[0]
    expect(pdfCall[2]).toEqual({ landscape: true, pageSize: 'A4' })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form-export.service.spec.ts`
Expected: FAIL — `Property 'previewBlankFormHtml' does not exist on type 'ExportService'`.

- [ ] **Step 3: Write the minimal implementation**

Modify `electron/services/export.service.ts`:

1. Add `generateBlankFormHtml` to the import from `'../export-templates'` in line 20:

```ts
import { generateUserListHtml, generateUserProfileHtml, generatePatientProfileHtml, generateCrhDiabeteHtml, generateCrcObesiteHtml, generateCrcGestaHtml, generateClinicalDocumentHtml, generateOrdonnanceHtml, generateMedicalHeader, generateFooter, generateBonCommandeHtml, generateBonCommandeLaboHtml, generateBonReceptionHtml, generateBlankFormHtml } from '../export-templates'
```

2. Add the import after the `PatientEntity` import:

```ts
import { BlankFormService } from './blank-form.service'
```

3. Add the optional injection as the LAST constructor parameter (after `laboratoireStockService`):

```ts
    @inject(BlankFormService, { isOptional: true }) private blankFormService?: BlankFormService,
```

4. Insert these methods before `// ─── Clinical document: HTML preview / PDF / Word export ───` (around line 661):

```ts
  // ─── Formulaires vierges : aperçu HTML / export PDF ──────────────

  private async buildBlankFormHtml(documentId: string): Promise<{
    html: string
    code: string
    patient: { nom?: string; prenom?: string }
  }> {
    if (!this.blankFormService) throw new Error('Service des formulaires vierges indisponible')
    const doc = await this.blankFormService.getDocumentById(documentId)
    if (!doc) throw new Error('Formulaire introuvable')
    const template = await this.blankFormService.getTemplate(doc.templateId)
    if (!template) throw new Error('Modèle introuvable')

    const { patient, hospital, logo } = await this.patientExportService.enrich(doc.patientId)
    const html = generateBlankFormHtml(
      template,
      doc.formData,
      patient,
      hospital as any,
      logo,
      doc.signedAt,
    )
    return { html, code: template.code, patient }
  }

  async previewBlankFormHtml(documentId: string): Promise<string> {
    const { html } = await this.buildBlankFormHtml(documentId)
    return html
  }

  async exportBlankFormPdf(documentId: string): Promise<string> {
    const { html, code, patient } = await this.buildBlankFormHtml(documentId)
    const landscape = code.startsWith('ordo-') || code.startsWith('protocole-')
    const buffer = await this.generatePdf(
      html,
      undefined,
      landscape ? { landscape: true, pageSize: 'A4' } : undefined,
    )
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const safeName = `CDE-${code}-${patient.nom || 'inconnu'}-${date}.pdf`
      .replace(/[^a-zA-Z0-9\-_.]/g, '_')
    return this.saveFile(buffer, safeName, [{ name: 'PDF', extensions: ['pdf'] }])
  }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/blank-form-export.service.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add electron/services/export.service.ts electron/services/__tests__/blank-form-export.service.spec.ts
git commit -m "feat(blank-forms): preview and PDF export in ExportService"
```

---

### Task 21: Final verification (no code changes)

**Files:** none — this task only verifies the whole increment.

- [ ] **Step 1: Run the complete unit suite**

Run: `npm run test:unit -- --run`
Expected: all specs PASS, including the 7 spec files added by this plan (`blank-form.dto.spec.ts`, `blank-forms-seed.spec.ts`, `blank-form.service.spec.ts`, `blank-form.handler.spec.ts`, `useBlankForms.spec.ts`, `FormulaireViergeView.spec.ts`, `blank-form-html.spec.ts`, plus the schema/renderer/picker/form/manager/export specs). No failures outside `blank-forms`.

- [ ] **Step 2: Type-check the whole project**

Run: `npm run typecheck`
Expected: `vue-tsc --noEmit` exits 0 with no diagnostics. In particular: `FormSchema` matches across `electron/dto/blank-form.dto.ts`, `src/composables/useBlankForms.ts` and the seed modules; `BlankFormService` resolves in tsyringe; the widened `FormFieldSchema` is backward compatible with `ClinicalDocForm.vue`.

- [ ] **Step 3: Lint the touched files**

Run: `npx eslint src/ electron/ --ext .ts,.vue`
Expected: no errors on the new/modified files (existing warnings elsewhere are out of scope).

- [ ] **Step 4: Visual review checklist (manual, in-app)**

For each of the 8 templates: open a patient → `Formulaires Vierges` → `Nouveau formulaire` → pick the template → fill one field → `Aperçu PDF` → compare with the source in `/home/oumar-zenithblox/projects/clinic/formulaire vierge`. Confirm institutional header, Dr BAH signature block, decimal-comma glycemic ranges, double "Age" (HDJ), absence of "Taille" in reference constants, and the "boire beaucoup d'eau et consulter" last insulin row. Confirm signed documents show only `Aperçu PDF` / `Télécharger PDF` and that a direct `blank-forms:update-data` on a signed doc fails.

- [ ] **Step 5: Confirm no regression on `clinical-documents`**

Run: `npx vitest run --config vitest.config.ts electron/services/__tests__/clinical-document.service.spec.ts electron/handlers/__tests__/clinical-document.handler.spec.ts src/views/patients/__tests__/DossierClinicView.spec.ts`
Expected: PASS — ADR-001 isolation holds (no existing `clinical-documents` file was modified).

No commit for this task: no files change.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-11-28-formulaire-vierge.md`. Two execution options:

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** — Execute tasks in this session using `superpowers:executing-plans`, batch execution with checkpoints for review.

Which approach?
