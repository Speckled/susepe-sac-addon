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
      Na aba <strong>Violações</strong>, preencha diretamente as colunas
      <strong>Solução</strong> e <strong>Descrição</strong> e execute.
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
  font-size: var(--fs-xs);
  font-weight: 700;
}

.action-field select {
  width: 100%;
  min-height: 36px;
  padding: 8px 25px 8px 9px;
  color: var(--ink);
  font-size: var(--fs-sm);
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

.hint {
  margin: 0;
  color: var(--ink-muted);
  font-size: var(--fs-2xs);
  line-height: 1.4;
}
</style>
