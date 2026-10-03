<script setup lang="ts">
import type { DateRangeFilters } from '../types/addon'

const props = defineProps<{
  range: Readonly<DateRangeFilters>
}>()

const emit = defineEmits<{
  update: [range: DateRangeFilters]
}>()

function updateDate(key: keyof DateRangeFilters, event: Event) {
  emit('update', { ...props.range, [key]: (event.target as HTMLInputElement).value })
}
</script>

<template>
  <div class="date-grid">
    <label class="date-field">
      <span>Data inicial</span>
      <input
        type="date"
        :value="range.startDate"
        :max="range.endDate"
        @change="updateDate('startDate', $event)"
      />
    </label>
    <label class="date-field">
      <span>Data final</span>
      <input
        type="date"
        :value="range.endDate"
        :min="range.startDate"
        @change="updateDate('endDate', $event)"
      />
    </label>
  </div>
</template>

<style scoped>
.date-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.date-field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
}

.date-field span {
  color: var(--ink-muted);
  font-size: 0.65rem;
  font-weight: 700;
}

.date-field input {
  width: 100%;
  min-width: 0;
  padding: 8px 7px;
  color: var(--ink);
  font-size: 0.68rem;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: 7px;
}
</style>
