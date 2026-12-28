<template>
  <nav
    class="document-section-nav"
    role="tablist"
    aria-label="Sections du document"
  >
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      role="tab"
      class="document-section-nav__tab"
      :class="{ 'document-section-nav__tab--active': tab.key === modelValue }"
      :aria-selected="tab.key === modelValue"
      :data-section-tab="tab.key"
      @click="$emit('update:modelValue', tab.key)"
    >
      {{ tab.label }}
    </button>
  </nav>
</template>

<script setup lang="ts">
export interface DocumentSectionTab {
  key: string
  label: string
}

defineProps<{
  tabs: DocumentSectionTab[]
  modelValue: string
}>()

defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<style scoped>
.document-section-nav {
  display: flex;
  align-items: stretch;
  gap: 4px;
  overflow-x: auto;
  padding: 4px;
  border: 1px solid var(--cd-border, #dbe4e2);
  border-radius: var(--cd-radius-md, 10px);
  background: var(--cd-gray-50, #f8fafc);
}

.document-section-nav__tab {
  flex: 1 0 auto;
  padding: 8px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--cd-gray-600, #334155);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}

.document-section-nav__tab:hover {
  background: var(--cd-white, #fff);
  border-color: var(--cd-border, #dbe4e2);
}

.document-section-nav__tab--active {
  background: var(--cd-primary, #0e7c7b);
  border-color: var(--cd-primary, #0e7c7b);
  color: #fff;
}

.document-section-nav__tab:focus-visible {
  outline: 2px solid var(--cd-primary, #0e7c7b);
  outline-offset: 2px;
}
</style>
