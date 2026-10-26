<script setup lang="ts">
import { computed } from 'vue'
import type { OperationSummary } from '../types/addon'

const props = defineProps<{
  summary: Readonly<OperationSummary>
  variant?: 'extraction' | 'resolution'
}>()

const metrics = computed(() => {
  if (props.variant === 'resolution') {
    return [
      { key: 'found', label: 'Na fila' },
      { key: 'valid', label: 'Válidas' },
      { key: 'skipped', label: 'Já concluídas' },
      { key: 'appended', label: 'Executadas' },
      { key: 'failed', label: 'Falhas' },
    ] as const
  }
  return [
    { key: 'found', label: 'Encontrados' },
    { key: 'valid', label: 'Válidos' },
    { key: 'skipped', label: 'Já existentes' },
    { key: 'appended', label: 'Adicionados' },
    { key: 'failed', label: 'Falhas' },
  ] as const
})
</script>

<template>
  <dl class="summary-grid">
    <div v-for="metric in metrics" :key="metric.key" class="summary-item" :data-metric="metric.key">
      <dt>{{ metric.label }}</dt>
      <dd>{{ summary[metric.key] }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.summary-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
  margin: 0;
}

.summary-item {
  min-width: 0;
  padding: 8px 3px;
  text-align: center;
  background: var(--neutral-soft);
  border-radius: 6px;
}

.summary-item[data-metric='appended'] {
  color: var(--ok-ink);
  background: var(--ok-soft);
}

.summary-item[data-metric='failed'] {
  color: var(--danger-ink);
  background: var(--danger-soft);
}

.summary-item dt {
  overflow: hidden;
  font-size: var(--fs-2xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-item dd {
  margin: 2px 0 0;
  font-family: var(--font-display);
  font-size: var(--fs-lg);
  font-weight: 800;
}
</style>
