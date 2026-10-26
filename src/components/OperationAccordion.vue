<script setup lang="ts">
import { computed, watch } from 'vue'
import OperationProgress from './OperationProgress.vue'
import RunSummary from './RunSummary.vue'
import type { MockScenario, OperationState, OperationStatus } from '../types/addon'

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

const open = defineModel<boolean>('open', { default: false })

const statusLabels: Record<OperationStatus, string> = {
  idle: 'PRONTO',
  running: 'EM CURSO',
  success: 'CONCLUÍDO',
  empty: 'SEM DADOS',
  error: 'FALHA',
}

const isResolution = computed(
  () => props.operation.id === 'violationsResolution' || props.operation.id === 'suspiciousResolution',
)
const statusLabel = computed(() => statusLabels[props.operation.status])
const buttonLabel = computed(() => {
  if (props.activeOperation) return 'Executando...'
  return isResolution.value ? 'Executar resolução' : 'Executar extração'
})
const scenarioDisabled = computed(() => props.activeOperation || props.operation.status === 'running')

watch(
  () => props.operation.status,
  (status) => {
    if (status === 'running' || status === 'error') open.value = true
  },
  { immediate: true },
)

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
      <span class="operation-state" :data-state="operation.status">{{ statusLabel }}</span>
      <svg
        class="chevron"
        :class="{ 'chevron--open': open }"
        width="14"
        height="14"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M5 7.5 10 12.5 15 7.5"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <div v-show="open" :id="`operation-${operation.id}`" class="operation-body">
      <slot></slot>

      <label v-if="showScenario" class="scenario-field">
        <span>Cenário de desenvolvimento</span>
        <select :value="operation.scenario" :disabled="scenarioDisabled" @change="updateScenario">
          <option value="success">Sucesso</option>
          <option value="empty">Sem resultados</option>
          <option value="session-expired">Sessão SAC24 expirada</option>
          <option value="partial-failure">Falha parcial</option>
        </select>
      </label>

      <OperationProgress v-if="operation.progress" :progress="operation.progress" />
      <RunSummary
        v-if="operation.summary"
        :summary="operation.summary"
        :variant="isResolution ? 'resolution' : 'extraction'"
      />
      <p v-if="operation.status === 'empty'" class="empty-message">
        Nenhum registro foi encontrado para os filtros informados.
      </p>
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
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-small);
}

.operation-card[data-status='running'] {
  border-color: var(--info-line);
}

.operation-card[data-status='error'] {
  border-color: var(--danger-line);
}

.operation-heading {
  display: grid;
  width: 100%;
  grid-template-columns: 30px minmax(0, 1fr) auto 16px;
  gap: 9px;
  align-items: center;
  padding: 13px;
  color: var(--ink);
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: var(--radius);
}

.operation-index {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  color: var(--ink-muted);
  font: var(--fs-xs) var(--font-mono);
  background: var(--neutral-soft);
  border-radius: 5px;
}

.operation-title {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.operation-title strong {
  font-family: var(--font-display);
  font-size: var(--fs-md);
}

.operation-title small {
  overflow: hidden;
  color: var(--ink-muted);
  font-size: var(--fs-2xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.operation-state {
  padding: 4px 6px;
  color: var(--neutral-ink);
  font-size: var(--fs-2xs);
  font-weight: 800;
  letter-spacing: 0.06em;
  background: var(--neutral-soft);
  border-radius: var(--radius-xs);
}

.operation-state[data-state='running'] {
  color: var(--info-ink);
  background: var(--info-soft);
}

.operation-state[data-state='success'] {
  color: var(--ok-ink);
  background: var(--ok-soft);
}

.operation-state[data-state='empty'] {
  color: var(--ink-muted);
  background: var(--neutral-soft);
}

.operation-state[data-state='error'] {
  color: var(--danger-ink);
  background: var(--danger-soft);
}

.chevron {
  color: var(--ink-muted);
  transition: transform 160ms ease;
}

.chevron--open {
  transform: rotate(180deg);
}

.operation-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 13px 13px;
  border-top: 1px solid var(--neutral-soft);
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
  background: var(--warn-surface);
  border: 1px dashed var(--warn-line);
  border-radius: var(--radius-sm);
}

.scenario-field span {
  color: var(--warn-ink);
  font-size: var(--fs-2xs);
  font-weight: 700;
}

.scenario-field select {
  max-width: 145px;
  padding: 5px;
  font: var(--fs-xs) var(--font-body);
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--warn-line);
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
  font-size: var(--fs-xs);
  line-height: 1.4;
}

.operation-action p {
  color: var(--ink-muted);
}

.empty-message {
  padding: 9px;
  color: var(--ink-muted);
  background: var(--neutral-soft);
  border-radius: var(--radius-sm);
}

.error-message {
  padding: 9px;
  color: var(--danger-ink);
  background: var(--danger-soft);
  border-radius: var(--radius-sm);
}

.execute-button {
  min-height: 34px;
  padding: 9px 12px;
  color: var(--on-blue);
  font-size: var(--fs-xs);
  font-weight: 800;
  background: var(--blue);
  border: 0;
  border-radius: var(--radius-sm);
}
</style>
