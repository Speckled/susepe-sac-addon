<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import AccountHeader from './components/AccountHeader.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import OperationAccordion from './components/OperationAccordion.vue'
import OperationProgress from './components/OperationProgress.vue'
import SacSessionStatus from './components/SacSessionStatus.vue'
import SpreadsheetStatus from './components/SpreadsheetStatus.vue'
import SuspiciousFilters from './components/SuspiciousFilters.vue'
import SuspiciousResolutionFilters from './components/SuspiciousResolutionFilters.vue'
import ToastHost from './components/ToastHost.vue'
import ViolationFilters from './components/ViolationFilters.vue'
import ViolationResolutionFilters from './components/ViolationResolutionFilters.vue'
import { useAddonShell } from './composables/useAddonShell'
import { createRuntimeServices } from './services/runtimeServices'
import type { OperationId } from './types/addon'

const runtime = createRuntimeServices()
const authIsMock = runtime.authMode === 'mock'

const {
  account,
  sacSession,
  spreadsheet,
  operations,
  accordionOpen,
  authShouldFail,
  activeOperation,
  prerequisitesReady,
  executionHint,
  toasts,
  dismissToast,
  signIn,
  restoreAccount,
  signOut,
  checkSacSession,
  connectSpreadsheet,
  updateFilters,
  updateScenario,
  setAccordionOpen,
  execute,
} = useAddonShell(runtime.services)

const operationTitles: Record<OperationId, string> = {
  violations: 'Extração de Violações',
  suspicious: 'Extração de Jammers',
  violationsResolution: 'Resolução de Violações',
  suspiciousResolution: 'Resolução de Jammers',
  monitored: 'Extração de Monitorados',
}

const operationCountLabel = computed(() => `${String(Object.keys(operationTitles).length).padStart(2, '0')} fluxos`)

const pendingExecute = shallowRef<OperationId | null>(null)
const confirmTitle = 'Confirmar execução'
const confirmMessage = computed(() => {
  if (!pendingExecute.value) return ''
  return `Executar “${operationTitles[pendingExecute.value]}” com os filtros atuais? Os registros serão sincronizados com a planilha.`
})

const activeRun = computed(() => {
  const id = activeOperation.value
  if (!id) return null
  const operation = operations[id]
  return { id, title: operationTitles[id], progress: operation.progress }
})

function requestExecute(id: OperationId) {
  pendingExecute.value = id
}

function cancelExecute() {
  pendingExecute.value = null
}

function confirmExecute() {
  const id = pendingExecute.value
  pendingExecute.value = null
  if (id) void execute(id)
}

onMounted(restoreAccount)
</script>

<template>
  <div class="app-shell">
    <AccountHeader :account="account" @sign-in="signIn" @sign-out="signOut" />

    <main class="workspace">
      <section class="intro-block">
        <div>
          <span class="section-kicker">CENTRAL DE OPERAÇÕES</span>
          <h1>Sincronização assistida</h1>
          <p>Prepare, execute e acompanhe cada etapa sem sair do SAC24.</p>
        </div>
        <span class="mock-badge">{{ authIsMock ? 'MODO SIMULADO' : 'AUTH GOOGLE ATIVO' }}</span>
      </section>

      <section class="connection-stack" aria-label="Conexões necessárias">
        <SacSessionStatus :session="sacSession" @check="checkSacSession" />
        <SpreadsheetStatus
          :spreadsheet="spreadsheet"
          :account-ready="account.status === 'ready'"
          @connect="connectSpreadsheet"
        />
      </section>

      <label v-if="authIsMock" class="developer-toggle">
        <input v-model="authShouldFail" type="checkbox" />
        <span>Simular falha no próximo login Google</span>
      </label>

      <section class="operations-section" aria-labelledby="operations-title">
        <div class="section-heading">
          <h2 id="operations-title">Operações disponíveis</h2>
          <span>{{ operationCountLabel }}</span>
        </div>

        <div v-if="activeRun" class="active-run" aria-live="polite">
          <div class="active-run-copy">
            <span>Em execução</span>
            <strong>{{ activeRun.title }}</strong>
          </div>
          <OperationProgress v-if="activeRun.progress" :progress="activeRun.progress" />
        </div>

        <div class="operation-list">
          <OperationAccordion
            :operation="operations.violations"
            title="Extração de Violações"
            description="Extrair ocorrências por tipo e histórico"
            index="01"
            :open="accordionOpen.violations"
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'violations'"
            :show-scenario="authIsMock"
            @update:open="setAccordionOpen('violations', $event)"
            @execute="requestExecute('violations')"
            @update-scenario="updateScenario('violations', $event)"
          >
            <ViolationFilters
              :filters="operations.violations.filters"
              @update="updateFilters('violations', $event)"
            />
          </OperationAccordion>

          <OperationAccordion
            :operation="operations.suspicious"
            title="Extração de Jammers"
            description="Extrair situações suspeitas conforme os filtros"
            index="02"
            :open="accordionOpen.suspicious"
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'suspicious'"
            :show-scenario="authIsMock"
            @update:open="setAccordionOpen('suspicious', $event)"
            @execute="requestExecute('suspicious')"
            @update-scenario="updateScenario('suspicious', $event)"
          >
            <SuspiciousFilters
              :filters="operations.suspicious.filters"
              @update="updateFilters('suspicious', $event)"
            />
          </OperationAccordion>

          <OperationAccordion
            :operation="operations.violationsResolution"
            title="Resolução de Violações"
            description="Justificar e notificar as ocorrências da fila de resolução"
            index="03"
            :open="accordionOpen.violationsResolution"
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'violationsResolution'"
            :show-scenario="authIsMock"
            @update:open="setAccordionOpen('violationsResolution', $event)"
            @execute="requestExecute('violationsResolution')"
            @update-scenario="updateScenario('violationsResolution', $event)"
          >
            <ViolationResolutionFilters
              :filters="operations.violationsResolution.filters"
              @update="updateFilters('violationsResolution', $event)"
            />
          </OperationAccordion>

          <OperationAccordion
            :operation="operations.suspiciousResolution"
            title="Resolução de Jammers"
            description="Tratar as situações suspeitas da fila de resolução"
            index="04"
            :open="accordionOpen.suspiciousResolution"
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'suspiciousResolution'"
            :show-scenario="authIsMock"
            @update:open="setAccordionOpen('suspiciousResolution', $event)"
            @execute="requestExecute('suspiciousResolution')"
            @update-scenario="updateScenario('suspiciousResolution', $event)"
          >
            <SuspiciousResolutionFilters />
          </OperationAccordion>
          <OperationAccordion
            :operation="operations.monitored"
            title="Extração de Monitorados"
            description="Extrair todos os monitorados com o status dos dispositivos"
            index="05"
            :open="accordionOpen.monitored"
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'monitored'"
            :show-scenario="authIsMock"
            @update:open="setAccordionOpen('monitored', $event)"
            @execute="requestExecute('monitored')"
            @update-scenario="updateScenario('monitored', $event)"
          >
            <p>Atualiza a aba Monitorados com todos os cadastros, incluindo os que não possuem dispositivo. Mantenha o addon aberto até a conclusão da leitura do inventário.</p>
          </OperationAccordion>
        </div>
      </section>
    </main>

    <footer class="app-footer">
      <span>Milestone 01</span>
      <span>{{ authIsMock ? 'Dados demonstrativos' : 'Integração ativa' }}</span>
    </footer>

    <ConfirmDialog
      :open="pendingExecute !== null"
      :title="confirmTitle"
      :message="confirmMessage"
      confirm-label="Executar"
      @confirm="confirmExecute"
      @cancel="cancelExecute"
    />

    <ToastHost :toasts="toasts" @dismiss="dismissToast" />
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  background:
    linear-gradient(var(--canvas-rule) 1px, transparent 1px),
    var(--canvas);
  background-size: 100% 24px;
}

.workspace {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  padding: 17px 14px 20px;
}

.intro-block {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.section-kicker {
  color: var(--blue);
  font-size: var(--fs-2xs);
  font-weight: 800;
  letter-spacing: 0.12em;
}

.intro-block h1 {
  margin: 3px 0 2px;
  color: var(--navy);
  font-family: var(--font-display);
  font-size: var(--fs-xl);
  letter-spacing: -0.025em;
}

.intro-block p {
  max-width: 270px;
  margin: 0;
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  line-height: 1.4;
}

.mock-badge {
  flex: none;
  padding: 5px 7px;
  color: var(--warn-ink);
  font-size: var(--fs-2xs);
  font-weight: 800;
  letter-spacing: 0.08em;
  background: var(--warn-soft);
  border: 1px solid var(--warn-line);
  border-radius: var(--radius-xs);
}

.connection-stack,
.operation-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.developer-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--warn-ink);
  font-size: var(--fs-2xs);
}

.developer-toggle input {
  accent-color: var(--signal);
}

.operations-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.section-heading h2 {
  margin: 0;
  color: var(--navy);
  font-family: var(--font-display);
  font-size: var(--fs-md);
}

.section-heading span {
  color: var(--ink-muted);
  font: var(--fs-2xs) var(--font-mono);
  text-transform: uppercase;
}

.active-run {
  position: sticky;
  top: 8px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  background: var(--paper);
  border: 1px solid var(--info-line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-small);
}

.active-run-copy {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.active-run-copy span {
  color: var(--info-ink);
  font-size: var(--fs-2xs);
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.active-run-copy strong {
  color: var(--ink);
  font-family: var(--font-display);
  font-size: var(--fs-xs);
}

.app-footer {
  display: flex;
  justify-content: space-between;
  padding: 9px 14px;
  color: var(--footer-ink);
  font: var(--fs-2xs) var(--font-mono);
  background: var(--footer-bg);
  border-top: 1px solid var(--footer-line);
  text-transform: uppercase;
}
</style>
