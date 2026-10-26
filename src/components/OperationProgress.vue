<script setup lang="ts">
import type { OperationProgress } from '../types/addon'

defineProps<{
  progress: OperationProgress
}>()
</script>

<template>
  <div class="progress-block" aria-live="polite">
    <div class="progress-copy">
      <strong>{{ progress.label }}</strong>
      <span>{{ progress.percent }}%</span>
    </div>
    <div
      class="progress-track"
      role="progressbar"
      :aria-valuenow="progress.percent"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <span :style="{ width: `${progress.percent}%` }"></span>
    </div>
    <small>{{ progress.detail }}</small>
  </div>
</template>

<style scoped>
.progress-block {
  padding: 10px;
  background: var(--surface-sunken);
  border-radius: 8px;
}

.progress-copy {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-sm);
}

.progress-copy span,
.progress-block small {
  color: var(--ink-muted);
}

.progress-track {
  height: 6px;
  margin: 7px 0;
  overflow: hidden;
  background: var(--surface-track);
  border-radius: 10px;
}

.progress-track span {
  display: block;
  height: 100%;
  background: var(--blue);
  border-radius: inherit;
  transition: width 180ms ease;
}

.progress-block small {
  display: block;
  font-size: var(--fs-xs);
  line-height: 1.35;
}
</style>
