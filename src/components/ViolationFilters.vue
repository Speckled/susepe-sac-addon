<script setup lang="ts">
import {
  regionOptions,
  violationHistoryTypeOptions,
  violationTypeOptions,
} from '../constants/operationOptions'
import type { ViolationFilters, ViolationHistoryType, ViolationTypeValue } from '../types/addon'
import { useLocationFiltering } from '../composables/useLocationFiltering'
import DateRangeFields from './DateRangeFields.vue'
import MultiSelectField from './MultiSelectField.vue'

const props = defineProps<{
  filters: Readonly<ViolationFilters>
}>()

const emit = defineEmits<{
  update: [filters: ViolationFilters]
}>()

const { availableLocations, pruneLocations } = useLocationFiltering(() => props.filters.regions)

function updateDates(range: Pick<ViolationFilters, 'startDate' | 'endDate'>) {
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

function updateViolationTypes(values: string[]) {
  const validTypes = values.filter((value): value is ViolationTypeValue =>
    violationTypeOptions.some((option) => option.value === value),
  )
  emit('update', { ...props.filters, violationTypes: validTypes })
}

function updateHistoryType(event: Event) {
  emit('update', {
    ...props.filters,
    historyType: (event.target as HTMLSelectElement).value as ViolationHistoryType,
  })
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
          label="Tipos de violação"
          :options="violationTypeOptions"
          :model-value="filters.violationTypes"
          empty-label="Todas as violações"
          search-placeholder="Buscar tipo de violação"
          @update:model-value="updateViolationTypes"
        />
      </div>
      <label class="filter-field">
        <span>Tipo de histórico</span>
        <select :value="filters.historyType" @change="updateHistoryType">
          <option v-for="option in violationHistoryTypeOptions" :key="option.value" :value="option.value">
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
  font-size: 0.65rem;
  font-weight: 700;
}

.filter-field select {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  padding: 8px 25px 8px 9px;
  color: var(--ink);
  font-size: 0.68rem;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: 7px;
}

@media (max-width: 370px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }
}
</style>