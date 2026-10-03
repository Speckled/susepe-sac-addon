<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { SelectOption } from '../constants/operationOptions'

const props = defineProps<{
  label: string
  options: readonly SelectOption<string>[]
  modelValue: readonly string[]
  emptyLabel?: string
  searchPlaceholder?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [values: string[]]
}>()

const search = shallowRef('')
const selectedValues = computed(() => new Set(props.modelValue))
const visibleOptions = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('pt-BR')
  if (!query) return props.options
  return props.options.filter((option) => option.label.toLocaleLowerCase('pt-BR').includes(query))
})
const selectionLabel = computed(() => {
  if (props.modelValue.length === 0) return props.emptyLabel ?? 'Todos'
  if (props.modelValue.length === 1) {
    return props.options.find((option) => option.value === props.modelValue[0])?.label ?? '1 selecionado'
  }
  return `${props.modelValue.length} selecionados`
})

function toggleValue(value: string, checked: boolean) {
  const nextValues = new Set(props.modelValue)
  if (checked) nextValues.add(value)
  else nextValues.delete(value)
  emit('update:modelValue', [...nextValues])
}
</script>

<template>
  <label class="field-label">{{ label }}</label>
  <details class="multi-select">
    <summary>
      <span>{{ selectionLabel }}</span>
      <span class="selection-count">{{ modelValue.length || 'TODOS' }}</span>
    </summary>

    <div class="option-panel">
      <div class="option-toolbar">
        <input
          v-model="search"
          type="search"
          :placeholder="searchPlaceholder ?? 'Buscar opção'"
          :aria-label="`Buscar em ${label}`"
        />
        <button
          v-if="modelValue.length > 0"
          type="button"
          class="clear-button"
          @click="emit('update:modelValue', [])"
        >
          Limpar
        </button>
      </div>

      <div class="option-list">
        <label v-for="option in visibleOptions" :key="option.value" class="option-row">
          <input
            type="checkbox"
            :value="option.value"
            :checked="selectedValues.has(option.value)"
            @change="toggleValue(option.value, ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ option.label }}</span>
        </label>
        <p v-if="visibleOptions.length === 0" class="no-options">Nenhuma opção encontrada.</p>
      </div>
    </div>
  </details>
</template>

<style scoped>
.field-label {
  color: var(--ink-muted);
  font-size: 0.65rem;
  font-weight: 700;
}

.multi-select {
  position: relative;
}

.multi-select summary {
  display: grid;
  min-height: 36px;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 8px 9px;
  color: var(--ink);
  font-size: 0.7rem;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  cursor: pointer;
  list-style: none;
}

.multi-select summary::-webkit-details-marker {
  display: none;
}

.multi-select summary > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selection-count {
  color: var(--blue);
  font: 0.54rem var(--font-mono);
}

.option-panel {
  margin-top: 5px;
  overflow: hidden;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  box-shadow: 0 8px 22px rgba(16, 42, 59, 0.12);
}

.option-toolbar {
  display: flex;
  gap: 6px;
  padding: 7px;
  border-bottom: 1px solid var(--line);
}

.option-toolbar input {
  min-width: 0;
  flex: 1;
  padding: 7px 8px;
  font-size: 0.68rem;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
}

.clear-button {
  padding: 0 7px;
  color: var(--blue);
  font-size: 0.61rem;
  font-weight: 700;
  background: transparent;
  border: 0;
}

.option-list {
  display: flex;
  max-height: 180px;
  flex-direction: column;
  overflow-y: auto;
  padding: 4px;
}

.option-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 7px;
  align-items: start;
  padding: 6px;
  font-size: 0.66rem;
  line-height: 1.35;
  border-radius: 4px;
}

.option-row:hover {
  background: #eef3f5;
}

.option-row input {
  margin: 2px 0 0;
  accent-color: var(--blue);
}

.no-options {
  margin: 0;
  padding: 10px;
  color: var(--ink-muted);
  font-size: 0.65rem;
  text-align: center;
}
</style>
