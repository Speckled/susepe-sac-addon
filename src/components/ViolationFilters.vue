<script setup lang="ts">
import {
  regionOptions,
  violationDurationOptions,
  violationHistoryTypeOptions,
  violationTypeOptions,
} from '../constants/operationOptions'
import type { ViolationFilters, ViolationHistoryType, ViolationTypeValue } from '../types/addon'
import { useLocationFiltering } from '../composables/useLocationFiltering'
import DateRangeFields from './DateRangeFields.vue'
import MultiSelectField from './MultiSelectField.vue'
import { computed } from 'vue'

const props = defineProps<{
  filters: Readonly<ViolationFilters>
}>()

const emit = defineEmits<{
  update: [filters: ViolationFilters]
}>()

const { availableLocations, pruneLocations } = useLocationFiltering(() => props.filters.regions)

const durationOrderError = computed(() => {
  if (
    props.filters.minDurationSeconds !== null &&
    props.filters.maxDurationSeconds !== null &&
    props.filters.minDurationSeconds > props.filters.maxDurationSeconds
  ) {
    return 'A duração mínima não pode ser maior que a duração máxima.'
  }
  return null
})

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

function parseDurationValue(value: string): number | null {
  if (value === '' || value === 'null') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function updateMinDuration(event: Event) {
  const value = parseDurationValue((event.target as HTMLSelectElement).value)
  emit('update', {
    ...props.filters,
    minDurationSeconds: value,
  })
}

function updateMaxDuration(event: Event) {
  const value = parseDurationValue((event.target as HTMLSelectElement).value)
  emit('update', {
    ...props.filters,
    maxDurationSeconds: value,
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
      <label class="filter-field">
        <span>Duração mínima</span>
        <select
          :value="filters.minDurationSeconds ?? ''"
          :aria-invalid="durationOrderError !== null || undefined"
          @change="updateMinDuration"
        >
          <option
            v-for="option in violationDurationOptions"
            :key="String(option.value)"
            :value="option.value ?? ''"
          >
            {{ option.label }}
          </option>
        </select>
      </label>
      <label class="filter-field">
        <span>Duração máxima</span>
        <select
          :value="filters.maxDurationSeconds ?? ''"
          :aria-invalid="durationOrderError !== null || undefined"
          @change="updateMaxDuration"
        >
          <option
            v-for="option in violationDurationOptions"
            :key="String(option.value)"
            :value="option.value ?? ''"
          >
            {{ option.label }}
          </option>
        </select>
      </label>
      <small
        v-if="durationOrderError"
        class="filter-error filter-error--full"
        role="alert"
      >{{ durationOrderError }}</small>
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

.filter-field select[aria-invalid='true'] {
  border-color: var(--danger-line);
}

.filter-error {
  margin: 0;
  color: var(--danger-ink);
  font-size: var(--fs-2xs);
  line-height: 1.35;
}

.filter-error--full {
  grid-column: 1 / -1;
}

@media (max-width: 370px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }
}
</style>