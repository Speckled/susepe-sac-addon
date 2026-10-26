<script setup lang="ts">
import {
  regionOptions,
  suspiciousCategoryOptions,
  suspiciousHandledStatusOptions,
} from '../constants/operationOptions'
import type { SuspiciousCategory, SuspiciousFilters, SuspiciousHandledStatus } from '../types/addon'
import { useLocationFiltering } from '../composables/useLocationFiltering'
import DateRangeFields from './DateRangeFields.vue'
import MultiSelectField from './MultiSelectField.vue'

const props = defineProps<{
  filters: Readonly<SuspiciousFilters>
}>()

const emit = defineEmits<{
  update: [filters: SuspiciousFilters]
}>()

const { availableLocations, pruneLocations } = useLocationFiltering(() => props.filters.regions)

function updateDates(range: Pick<SuspiciousFilters, 'startDate' | 'endDate'>) {
  emit('update', { ...props.filters, ...range })
}

function updateRegions(values: string[]) {
  const pruned = pruneLocations(values, props.filters.locationIds)
  emit('update', { ...props.filters, ...pruned })
}

function updateLocations(values: string[]) {
  const validIds = new Set(availableLocations.value.map((location) => location.value))
  emit('update', { ...props.filters, locationIds: values.filter((id) => validIds.has(id)) })
}

function updateCategories(values: string[]) {
  const validCategories = values.filter((value): value is SuspiciousCategory =>
    suspiciousCategoryOptions.some((option) => option.value === value),
  )
  emit('update', { ...props.filters, categories: validCategories })
}

function updateHandledStatus(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const handledStatus: SuspiciousHandledStatus = value === 'all' ? null : value === 'handled'
  emit('update', { ...props.filters, handledStatus })
}

function handledStatusValue() {
  if (props.filters.handledStatus === null) return 'all'
  return props.filters.handledStatus ? 'handled' : 'unhandled'
}
</script>

<template>
  <div class="filter-stack">
    <DateRangeFields :range="filters" @update="updateDates" />

    <div class="filter-grid">
      <div class="filter-field">
        <MultiSelectField
          label="Regiões"
          :options="regionOptions"
          :model-value="filters.regions"
          empty-label="Todas as regiões"
          @update:model-value="updateRegions"
        />
      </div>
      <div class="filter-field">
        <MultiSelectField
          label="Estabelecimentos"
          :options="availableLocations"
          :model-value="filters.locationIds"
          empty-label="Todos os estabelecimentos"
          search-placeholder="Buscar estabelecimento"
          @update:model-value="updateLocations"
        />
      </div>
      <div class="filter-field">
        <MultiSelectField
          label="Tipos de suspeita"
          :options="suspiciousCategoryOptions"
          :model-value="filters.categories"
          empty-label="Todos os tipos"
          @update:model-value="updateCategories"
        />
      </div>
      <label class="filter-field">
        <span>Status de tratamento</span>
        <select :value="handledStatusValue()" @change="updateHandledStatus">
          <option
            v-for="option in suspiciousHandledStatusOptions"
            :key="String(option.value)"
            :value="option.value === null ? 'all' : option.value ? 'handled' : 'unhandled'"
          >
            {{ option.label }}
          </option>
        </select>
      </label>
    </div>
  </div>
</template>

<style scoped>
.filter-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.filter-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  align-items: start;
}

.filter-field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
}

.filter-field > span {
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  font-weight: 700;
}

.filter-field select {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  padding: 8px 25px 8px 9px;
  color: var(--ink);
  font-size: var(--fs-sm);
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

@media (max-width: 370px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }
}
</style>
