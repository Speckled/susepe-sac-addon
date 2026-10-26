<script setup lang="ts">
import type { SpreadsheetState } from '../types/addon'

defineProps<{
  spreadsheet: Readonly<SpreadsheetState>
  accountReady: boolean
}>()

defineEmits<{
  connect: []
}>()
</script>

<template>
  <section class="sheet-card" aria-labelledby="sheet-title">
    <div class="sheet-symbol" aria-hidden="true">▦</div>
    <div class="sheet-copy">
      <span id="sheet-title">Planilha pessoal</span>
      <strong>{{ spreadsheet.name }}</strong>
      <small v-if="spreadsheet.status === 'ready'">Conectada para esta conta</small>
      <small v-else-if="spreadsheet.status === 'error'" class="sheet-error">{{ spreadsheet.error }}</small>
      <small v-else>Ainda não conectada</small>
    </div>
    <button
      v-if="spreadsheet.status !== 'ready'"
      class="secondary-button"
      type="button"
      :disabled="!accountReady || spreadsheet.status === 'loading'"
      @click="$emit('connect')"
    >
      {{ spreadsheet.status === 'loading' ? 'Buscando...' : 'Conectar' }}
    </button>
    <span v-else class="ready-mark" aria-label="Planilha conectada">✓</span>
  </section>
</template>

<style scoped>
.sheet-card {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 11px 13px;
  background: var(--surface-subtle);
  border: 1px solid var(--surface-subtle-line);
  border-radius: var(--radius);
}

.sheet-symbol {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: var(--ok-ink);
  font-size: 1.1rem;
  background: var(--ok-soft);
  border-radius: var(--radius-sm);
}

.sheet-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.sheet-copy span {
  color: var(--ink-muted);
  font-size: var(--fs-2xs);
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.sheet-copy strong {
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  text-overflow: ellipsis;
}

.sheet-copy small {
  color: var(--ink-muted);
  font-size: var(--fs-xs);
}

.sheet-error {
  color: var(--danger-ink);
}

.secondary-button {
  min-height: 32px;
  padding: 7px 10px;
  color: var(--control-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

.ready-mark {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  color: var(--ok-ink);
  background: var(--ok-soft);
  border-radius: 50%;
}
</style>
