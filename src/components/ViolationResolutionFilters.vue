<script setup lang="ts">
import { violationResolutionActionOptions } from '../constants/operationOptions'
import type { ViolationResolutionAction, ViolationResolutionFilters } from '../types/addon'

const props = defineProps<{
  filters: Readonly<ViolationResolutionFilters>
}>()

const emit = defineEmits<{
  update: [filters: ViolationResolutionFilters]
}>()

function updateAction(event: Event) {
  emit('update', { action: (event.target as HTMLSelectElement).value as ViolationResolutionAction })
}
</script>

<template>
  <div class="resolution-filters">
    <label class="action-field">
      <span>Ação de resolução</span>
      <select :value="filters.action" @change="updateAction">
        <option v-for="option in violationResolutionActionOptions" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
    </label>
    <p class="hint">
      Copie as linhas desejadas de <strong>Violations</strong> para a aba
      <strong>Violations Resolution</strong>, preencha as colunas
      <strong>Justification</strong> e <strong>Description</strong> e execute.
    </p>
  </div>
</template>

<style scoped>
.resolution-filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.action-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.action-field span {
  color: var(--ink-muted);
  font-size: 0.65rem;
  font-weight: 700;
}

.action-field select {
  width: 100%;
  min-height: 36px;
  padding: 8px 25px 8px 9px;
  color: var(--ink);
  font-size: 0.68rem;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: 7px;
}

.hint {
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.62rem;
  line-height: 1.4;
}
</style>