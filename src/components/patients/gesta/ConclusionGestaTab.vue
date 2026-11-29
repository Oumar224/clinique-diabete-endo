<!-- ConclusionGestaTab — CRC Diabète gestationnel : synthèse clinique,
  décision thérapeutique, conseils/éducation, commentaires, prochain
  contrôle et suivi prévu. Même pattern que MotifProfilObesiteTab :
  une StagedCollapsibleSection par bloc, `draft` isolé tant que
  `Enregistrer` n'a pas été cliqué, puis `change` émis au `save` ;
  `:disabled="readonly"` partout.
-->
<template>
  <el-form label-position="top" class="tab-form">
    <StagedCollapsibleSection
      :ref="setSectionRef('synthese')"
      title="Synthèse clinique"
      :keys="['syntheseClinique']"
      :model-value="props.data"
      :readonly="readonly"
      @save="emit('change')"
    >
      <template #default="{ draft }">
        <el-form-item label="Synthèse clinique">
          <el-input
            v-model="draft.syntheseClinique"
            type="textarea"
            :rows="4"
            :disabled="readonly"
            placeholder="Synthèse clinique…"
          />
        </el-form-item>
      </template>
    </StagedCollapsibleSection>

    <div class="section-preview">
      <FormPreview
        title="Synthèse clinique"
        variant="compact"
        :fields="synthesePreviewFields"
        @edit="() => openSection('synthese')"
      />
    </div>

    <StagedCollapsibleSection
      :ref="setSectionRef('decision')"
      title="Décision thérapeutique"
      :keys="['decision', 'decisionAutre']"
      :model-value="props.data"
      :readonly="readonly"
      @save="emit('change')"
    >
      <template #default="{ draft }">
        <div class="history-table-toolbar">
          <button
            type="button"
            class="history-th-btn history-multi-btn"
            @click.stop="forwardMultiHistory('conclusionGesta')"
            :aria-label="'Voir courbes — Conclusion (grossesse)'"
            :title="'Voir courbes — Conclusion (grossesse)'"
          >
            Voir courbes <el-icon :size="14" class="history-th-icon" aria-hidden="true"><Clock /></el-icon>
          </button>
        </div>
        <el-form-item label="Décision thérapeutique">
          <div class="field-history">
            <el-radio-group v-model="draft.decision" :disabled="readonly">
              <el-radio value="maintien">{{ DECISION_LABELS.maintien }}</el-radio>
              <el-radio value="adaptation">{{ DECISION_LABELS.adaptation }}</el-radio>
              <el-radio value="introduction_insuline">{{ DECISION_LABELS.introduction_insuline }}</el-radio>
              <el-radio value="renforcement_mhd">{{ DECISION_LABELS.renforcement_mhd }}</el-radio>
              <el-radio value="autre">{{ DECISION_LABELS.autre }}</el-radio>
            </el-radio-group>
            <button
              type="button"
              class="history-th-btn history-field-btn"
              @click.stop="forwardHistory('conclusion.decision')"
              :aria-label="'Voir historique Décision thérapeutique'"
              :title="'Voir historique Décision thérapeutique'"
            >
              <el-icon :size="14" class="history-th-icon" aria-hidden="true"><Clock /></el-icon>
            </button>
          </div>
        </el-form-item>
        <el-form-item v-if="draft.decision === 'autre'" label="Autre décision (préciser)">
          <el-input
            v-model="draft.decisionAutre"
            type="textarea"
            :rows="2"
            :disabled="readonly"
            placeholder="Préciser l'autre décision…"
          />
        </el-form-item>
      </template>
    </StagedCollapsibleSection>

    <div class="section-preview">
      <FormPreview
        title="Décision thérapeutique"
        variant="compact"
        :fields="decisionPreviewFields"
        @edit="() => openSection('decision')"
      />
    </div>

    <StagedCollapsibleSection
      :ref="setSectionRef('conseils')"
      title="Conseils / éducation"
      :keys="['conseilsNutritionnels', 'activitePhysique', 'educationAutosurveillance']"
      :model-value="props.data"
      :readonly="readonly"
      @save="emit('change')"
    >
      <template #default="{ draft }">
        <el-form-item label="Conseils nutritionnels délivrés">
          <el-switch
            v-model="draft.conseilsNutritionnels"
            active-text="Oui"
            inactive-text="Non"
            :disabled="readonly"
          />
        </el-form-item>
        <el-form-item label="Activité physique adaptée abordée">
          <el-switch
            v-model="draft.activitePhysique"
            active-text="Oui"
            inactive-text="Non"
            :disabled="readonly"
          />
        </el-form-item>
        <el-form-item label="Éducation à l'autosurveillance / aux hypoglycémies">
          <el-switch
            v-model="draft.educationAutosurveillance"
            active-text="Oui"
            inactive-text="Non"
            :disabled="readonly"
          />
        </el-form-item>
      </template>
    </StagedCollapsibleSection>

    <div class="section-preview">
      <FormPreview
        title="Conseils / éducation"
        variant="compact"
        :fields="conseilsPreviewFields"
        @edit="() => openSection('conseils')"
      />
    </div>

    <StagedCollapsibleSection
      :ref="setSectionRef('commentaires')"
      title="Commentaires et prochain contrôle"
      :keys="['commentaires', 'prochainControle']"
      :model-value="props.data"
      :readonly="readonly"
      @save="emit('change')"
    >
      <template #default="{ draft }">
        <el-form-item label="Commentaires">
          <el-input
            v-model="draft.commentaires"
            type="textarea"
            :rows="3"
            :disabled="readonly"
            placeholder="Commentaires…"
          />
        </el-form-item>
        <el-form-item label="Prochain contrôle">
          <el-date-picker
            v-model="draft.prochainControle"
            type="date"
            value-format="YYYY-MM-DD"
            format="DD/MM/YYYY"
            style="width: 100%"
            :disabled="readonly"
          />
        </el-form-item>
      </template>
    </StagedCollapsibleSection>

    <div class="section-preview">
      <FormPreview
        title="Commentaires et prochain contrôle"
        variant="compact"
        :fields="commentairesPreviewFields"
        @edit="() => openSection('commentaires')"
      />
    </div>

    <StagedCollapsibleSection
      :ref="setSectionRef('suivi')"
      title="Suivi prévu"
      :keys="['suiviPrevu', 'suiviPrevuAutre']"
      :model-value="props.data"
      :readonly="readonly"
      @save="emit('change')"
    >
      <template #default="{ draft }">
        <el-form-item label="Suivi prévu">
          <el-checkbox-group v-model="draft.suiviPrevu" :disabled="readonly">
            <el-checkbox value="diabetologie">{{ SUIVI_LABELS.diabetologie }}</el-checkbox>
            <el-checkbox value="obstetrique">{{ SUIVI_LABELS.obstetrique }}</el-checkbox>
            <el-checkbox value="dietetique">{{ SUIVI_LABELS.dietetique }}</el-checkbox>
            <el-checkbox value="autre">{{ SUIVI_LABELS.autre }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item
          v-if="Array.isArray(draft.suiviPrevu) && draft.suiviPrevu.includes('autre')"
          label="Autre suivi (préciser)"
        >
          <el-input
            v-model="draft.suiviPrevuAutre"
            type="textarea"
            :rows="2"
            :disabled="readonly"
            placeholder="Préciser l'autre suivi…"
          />
        </el-form-item>
      </template>
    </StagedCollapsibleSection>

    <div class="section-preview">
      <FormPreview
        title="Suivi prévu"
        variant="compact"
        :fields="suiviPreviewFields"
        @edit="() => openSection('suivi')"
      />
    </div>
  </el-form>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Clock } from '@element-plus/icons-vue'
import type { CrcGestaFormData } from '@/types/crc-gesta'
import { DECISION_LABELS, SUIVI_LABELS } from '@/types/crc-gesta'
import { formatDate } from '@/utils/date'
import StagedCollapsibleSection from '@/components/common/StagedCollapsibleSection.vue'
import FormPreview from '@/components/common/FormPreview.vue'
import type { FormPreviewField } from '@/components/common/FormPreview.vue'

const props = withDefaults(defineProps<{
  data: CrcGestaFormData['conclusion']
  readonly?: boolean
  fieldMeta?: Record<string, string>
}>(), {
  readonly: false,
})

const emit = defineEmits<{
  change: []
  'open-history': [path: string]
  'open-multi-history': [group: string]
}>()

function metaFor(key: string): string | null {
  return props.fieldMeta?.[key] ?? null
}

function forwardHistory(path: string) {
  emit('open-history', path)
}

function forwardMultiHistory(group: string) {
  emit('open-multi-history', group)
}

const sectionRefs = ref<Record<string, InstanceType<typeof StagedCollapsibleSection> | null>>({})

function setSectionRef(key: string) {
  return (el: unknown) => {
    sectionRefs.value[key] = el as InstanceType<typeof StagedCollapsibleSection> | null
  }
}

async function openSection(key: string) {
  const section = sectionRefs.value[key]
  if (section && typeof section.open === 'function') {
    section.open()
  }
  await nextTick()
  sectionRefs.value[key]?.$el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

const synthesePreviewFields = computed<FormPreviewField[]>(() => [
  {
    label: 'Synthèse clinique',
    value: props.data.syntheseClinique,
    key: 'conclusion.syntheseClinique',
    updatedAt: metaFor('conclusion.syntheseClinique'),
    tracked: !!props.fieldMeta,
  },
])

const decisionPreviewFields = computed<FormPreviewField[]>(() => {
  const fields: FormPreviewField[] = [
    {
      label: 'Décision thérapeutique',
      value: props.data.decision
        ? (DECISION_LABELS[props.data.decision as keyof typeof DECISION_LABELS] ?? props.data.decision)
        : '',
      key: 'conclusion.decision',
      updatedAt: metaFor('conclusion.decision'),
      tracked: !!props.fieldMeta,
    },
  ]
  if (props.data.decisionAutre?.trim()) {
    fields.push({
      label: 'Autre décision',
      value: props.data.decisionAutre,
      key: 'conclusion.decisionAutre',
      updatedAt: metaFor('conclusion.decisionAutre'),
      tracked: !!props.fieldMeta,
    })
  }
  return fields
})

function ouiNon(value: boolean): string {
  return value ? 'Oui' : ''
}

const conseilsPreviewFields = computed<FormPreviewField[]>(() => [
  {
    label: 'Conseils nutritionnels',
    value: ouiNon(props.data.conseilsNutritionnels),
    key: 'conclusion.conseilsNutritionnels',
    updatedAt: metaFor('conclusion.conseilsNutritionnels'),
    tracked: !!props.fieldMeta,
  },
  {
    label: 'Activité physique',
    value: ouiNon(props.data.activitePhysique),
    key: 'conclusion.activitePhysique',
    updatedAt: metaFor('conclusion.activitePhysique'),
    tracked: !!props.fieldMeta,
  },
  {
    label: 'Éducation autosurveillance / hypoglycémies',
    value: ouiNon(props.data.educationAutosurveillance),
    key: 'conclusion.educationAutosurveillance',
    updatedAt: metaFor('conclusion.educationAutosurveillance'),
    tracked: !!props.fieldMeta,
  },
])

const commentairesPreviewFields = computed<FormPreviewField[]>(() => [
  {
    label: 'Commentaires',
    value: props.data.commentaires,
    key: 'conclusion.commentaires',
    updatedAt: metaFor('conclusion.commentaires'),
    tracked: !!props.fieldMeta,
  },
  {
    label: 'Prochain contrôle',
    value: props.data.prochainControle ? formatDate(props.data.prochainControle) : '',
    key: 'conclusion.prochainControle',
    updatedAt: metaFor('conclusion.prochainControle'),
    tracked: !!props.fieldMeta,
  },
])

const suiviPreviewFields = computed<FormPreviewField[]>(() => {
  const fields: FormPreviewField[] = [
    {
      label: 'Suivi prévu',
      value: props.data.suiviPrevu?.length
        ? props.data.suiviPrevu.map(s => SUIVI_LABELS[s] ?? s).join(', ')
        : '',
      key: 'conclusion.suiviPrevu',
      updatedAt: metaFor('conclusion.suiviPrevu'),
      tracked: !!props.fieldMeta,
    },
  ]
  if (props.data.suiviPrevuAutre?.trim()) {
    fields.push({
      label: 'Autre suivi',
      value: props.data.suiviPrevuAutre,
      key: 'conclusion.suiviPrevuAutre',
      updatedAt: metaFor('conclusion.suiviPrevuAutre'),
      tracked: !!props.fieldMeta,
    })
  }
  return fields
})
</script>

<style scoped>
.section-preview {
  margin: 8px 0 16px;
}
.history-table-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}
.field-history {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}
.field-history :deep(.el-radio-group) {
  flex: 1 1 auto;
  min-width: 0;
}
.history-field-btn,
.history-multi-btn {
  flex-shrink: 0;
  width: auto;
}
.history-th-btn {
  background: none;
  border: 0;
  font: inherit;
  color: inherit;
  padding: 0;
  text-align: left;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.history-th-btn:hover .history-th-icon {
  opacity: 0.7;
}
.history-th-btn:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
  border-radius: 4px;
}
.history-th-icon {
  cursor: pointer;
  color: var(--el-color-primary);
  vertical-align: middle;
  margin-left: 4px;
}
.history-th-icon:hover {
  opacity: 0.7;
}
</style>
