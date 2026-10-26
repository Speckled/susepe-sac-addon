<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef } from 'vue'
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

const open = shallowRef(false)
const search = shallowRef('')
const rootRef = useTemplateRef<HTMLElement>('root')
const searchInputRef = useTemplateRef<HTMLInputElement>('searchInput')
const fieldId = useId()
const panelId = `${fieldId}-panel`
const labelId = `${fieldId}-label`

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

function toggleOpen() {
  open.value = !open.value
  if (open.value) {
    search.value = ''
    void nextTick(() => searchInputRef.value?.focus())
  }
}

function close() {
  if (!open.value) return
  open.value = false
  search.value = ''
}

function toggleValue(value: string, checked: boolean) {
  const nextValues = new Set(props.modelValue)
  if (checked) nextValues.add(value)
  else nextValues.delete(value)
  emit('update:modelValue', [...nextValues])
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!open.value || !rootRef.value) return
  if (!rootRef.value.contains(event.target as Node)) close()
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation()
    close()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<template>
  <div ref="root" class="multi-select">
    <span :id="labelId" class="field-label">{{ label }}</span>
    <button
      type="button"
      class="select-trigger"
      :aria-labelledby="labelId"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="toggleOpen"
    >
      <span class="trigger-value">{{ selectionLabel }}</span>
      <span class="selection-count">{{ modelValue.length || 'TODOS' }}</span>
    </button>

    <div v-show="open" :id="panelId" class="option-panel">
      <div class="option-toolbar">
        <input
          ref="searchInput"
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
  </div>
</template>

<style scoped>
.multi-select {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
}

.field-label {
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  font-weight: 700;
}

.select-trigger {
  display: grid;
  width: 100%;
  min-height: 36px;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 8px 9px;
  color: var(--ink);
  font-size: var(--fs-sm);
  text-align: left;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

.trigger-value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selection-count {
  color: var(--blue);
  font: var(--fs-2xs) var(--font-mono);
}

.option-panel {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  left: 0;
  z-index: 30;
  overflow: hidden;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-panel);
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
  font-size: var(--fs-sm);
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: 5px;
}

.clear-button {
  padding: 0 7px;
  color: var(--blue);
  font-size: var(--fs-2xs);
  font-weight: 700;
  background: transparent;
  border: 0;
}

.option-list {
  display: flex;
  max-height: min(180px, 40vh);
  flex-direction: column;
  overflow-y: auto;
  padding: 4px;
}

.option-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 7px;
  align-items: start;
  padding: 7px 6px;
  font-size: var(--fs-xs);
  line-height: 1.35;
  border-radius: 4px;
  cursor: pointer;
}

.option-row:hover {
  background: var(--neutral-soft);
}

.option-row input {
  margin: 2px 0 0;
  accent-color: var(--blue);
}

.no-options {
  margin: 0;
  padding: 10px;
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  text-align: center;
}
</style>
