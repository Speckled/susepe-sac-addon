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
  background: #f3f6f4;
  border: 1px solid #d7e1db;
  border-radius: var(--radius);
}

.sheet-symbol {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: #23734d;
  font-size: 1.1rem;
  background: #d9f2e5;
  border-radius: 7px;
}

.sheet-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.sheet-copy span {
  color: var(--ink-muted);
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.sheet-copy strong {
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  text-overflow: ellipsis;
}

.sheet-copy small {
  color: var(--ink-muted);
  font-size: 0.65rem;
}

.sheet-error {
  color: #9b372e;
}

.secondary-button {
  padding: 7px 9px;
  color: var(--navy);
  font-size: 0.68rem;
  font-weight: 700;
  background: var(--paper);
  border: 1px solid #bdc9c1;
  border-radius: 7px;
}

.ready-mark {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  color: #176242;
  background: #d9f2e5;
  border-radius: 50%;
}
</style>
