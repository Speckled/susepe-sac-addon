<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import OperationProgress from './OperationProgress.vue'
import RunSummary from './RunSummary.vue'
import type { MockScenario, OperationState } from '../types/addon'

const props = defineProps<{
  operation: Readonly<OperationState>
  title: string
  description: string
  index: string
  disabled: boolean
  disabledHint: string | null
  activeOperation: boolean
  showScenario: boolean
}>()

const emit = defineEmits<{
  execute: []
  updateScenario: [scenario: MockScenario]
}>()

const open = shallowRef(props.operation.id === 'violations')
const isResolution = computed(() => props.operation.id === 'violationsResolution' || props.operation.id === 'suspiciousResolution')
const buttonLabel = computed(() => {
  if (props.activeOperation) return 'Executando...'
  return isResolution.value ? 'Executar resolução' : 'Executar extração'
})

function updateScenario(event: Event) {
  emit('updateScenario', (event.target as HTMLSelectElement).value as MockScenario)
}
</script>

<template>
  <article class="operation-card" :data-status="operation.status">
    <button
      class="operation-heading"
      type="button"
      :aria-expanded="open"
      :aria-controls="`operation-${operation.id}`"
      @click="open = !open"
    >
      <span class="operation-index">{{ index }}</span>
      <span class="operation-title">
        <strong>{{ title }}</strong>
        <small>{{ description }}</small>
      </span>
      <span class="operation-state" :data-state="operation.status">
        {{ operation.status === 'running' ? 'EM CURSO' : operation.status === 'error' ? 'FALHA' : operation.status === 'success' ? 'CONCLUÍDO' : 'PRONTO' }}
      </span>
      <span class="chevron" aria-hidden="true">⌄</span>
    </button>

    <div v-show="open" :id="`operation-${operation.id}`" class="operation-body">
      <slot></slot>

      <label v-if="showScenario" class="scenario-field">
        <span>Cenário de desenvolvimento</span>
        <select :value="operation.scenario" @change="updateScenario">
          <option value="success">Sucesso</option>
          <option value="empty">Sem resultados</option>
          <option value="session-expired">Sessão SAC24 expirada</option>
          <option value="partial-failure">Falha parcial</option>
        </select>
      </label>

      <OperationProgress v-if="operation.progress" :progress="operation.progress" />
      <RunSummary v-if="operation.summary" :summary="operation.summary" :variant="isResolution ? 'resolution' : 'extraction'" />
      <p v-if="operation.status === 'empty'" class="empty-message">Nenhum registro foi encontrado para os filtros informados.</p>
      <p v-if="operation.error" class="error-message" role="alert">{{ operation.error }}</p>

      <div class="operation-action">
        <p>{{ disabledHint ?? 'Execute para sincronizar os registros com a planilha.' }}</p>
        <button
          class="execute-button"
          type="button"
          :disabled="disabled || activeOperation"
          @click="$emit('execute')"
        >
          {{ buttonLabel }}
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.operation-card {
  overflow: hidden;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-small);
}

.operation-card[data-status='running'] {
  border-color: #9ab9c8;
}

.operation-card[data-status='error'] {
  border-color: #dda8a1;
}

.operation-heading {
  display: grid;
  width: 100%;
  grid-template-columns: 30px minmax(0, 1fr) auto 15px;
  gap: 9px;
  align-items: center;
  padding: 13px;
  color: var(--ink);
  text-align: left;
  background: transparent;
  border: 0;
}

.operation-index {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  color: var(--ink-muted);
  font: 0.65rem var(--font-mono);
  background: #edf0f1;
  border-radius: 5px;
}

.operation-title {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.operation-title strong {
  font-family: var(--font-display);
  font-size: 0.83rem;
}

.operation-title small {
  overflow: hidden;
  color: var(--ink-muted);
  font-size: 0.64rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.operation-state {
  padding: 4px 5px;
  color: #5d6972;
  font-size: 0.51rem;
  font-weight: 800;
  letter-spacing: 0.07em;
  background: #edf0f1;
  border-radius: 4px;
}

.operation-state[data-state='running'] {
  color: #1d607b;
  background: #ddecf2;
}

.chevron {
  color: var(--ink-muted);
}

.operation-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 13px 13px;
  border-top: 1px solid #edf0f1;
}

.operation-body > :first-child {
  margin-top: 12px;
}

.scenario-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px;
  background: #fff6dc;
  border: 1px dashed #dec786;
  border-radius: 7px;
}

.scenario-field span {
  color: #705f2d;
  font-size: 0.62rem;
  font-weight: 700;
}

.scenario-field select {
  max-width: 145px;
  padding: 5px;
  font: 0.64rem var(--font-body);
  background: #fffdf6;
  border: 1px solid #dec786;
  border-radius: 5px;
}

.operation-action {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 9px;
  align-items: center;
}

.operation-action p,
.empty-message,
.error-message {
  margin: 0;
  font-size: 0.64rem;
  line-height: 1.4;
}

.operation-action p {
  color: var(--ink-muted);
}

.empty-message {
  color: #55646e;
  padding: 9px;
  background: #eff3f5;
  border-radius: 7px;
}

.error-message {
  color: #942f27;
  padding: 9px;
  background: #fbe6e3;
  border-radius: 7px;
}

.execute-button {
  padding: 9px 11px;
  color: white;
  font-size: 0.68rem;
  font-weight: 800;
  background: var(--blue);
  border: 0;
  border-radius: 7px;
}
</style>
