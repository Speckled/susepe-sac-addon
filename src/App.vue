<script setup lang="ts">
import { onMounted } from 'vue'
import AccountHeader from './components/AccountHeader.vue'
import OperationAccordion from './components/OperationAccordion.vue'
import SacSessionStatus from './components/SacSessionStatus.vue'
import SpreadsheetStatus from './components/SpreadsheetStatus.vue'
import SuspiciousFilters from './components/SuspiciousFilters.vue'
import SuspiciousResolutionFilters from './components/SuspiciousResolutionFilters.vue'
import ViolationFilters from './components/ViolationFilters.vue'
import ViolationResolutionFilters from './components/ViolationResolutionFilters.vue'
import { useAddonShell } from './composables/useAddonShell'
import { createRuntimeServices } from './services/runtimeServices'

const runtime = createRuntimeServices()
const authIsMock = runtime.authMode === 'mock'

const {
  account,
  sacSession,
  spreadsheet,
  operations,
  authShouldFail,
  activeOperation,
  prerequisitesReady,
  executionHint,
  signIn,
  restoreAccount,
  signOut,
  checkSacSession,
  connectSpreadsheet,
  updateFilters,
  updateScenario,
  execute,
} = useAddonShell(runtime.services)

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
          <span>04 fluxos</span>
        </div>

        <div class="operation-list">
          <OperationAccordion
            :operation="operations.violations"
            title="Extração de Violações"
            description="Extrair ocorrências por tipo e histórico"
            index="01"
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'violations'"
            :show-scenario="authIsMock"
            @execute="execute('violations')"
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
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'suspicious'"
            :show-scenario="authIsMock"
            @execute="execute('suspicious')"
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
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'violationsResolution'"
            :show-scenario="authIsMock"
            @execute="execute('violationsResolution')"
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
            :disabled="!prerequisitesReady || activeOperation !== null"
            :disabled-hint="executionHint"
            :active-operation="activeOperation === 'suspiciousResolution'"
            :show-scenario="authIsMock"
            @execute="execute('suspiciousResolution')"
            @update-scenario="updateScenario('suspiciousResolution', $event)"
          >
            <SuspiciousResolutionFilters />
          </OperationAccordion>
        </div>
      </section>
    </main>

    <footer class="app-footer">
      <span>Milestone 01</span>
      <span>{{ authIsMock ? 'Dados demonstrativos' : 'Integração ativa' }}</span>
    </footer>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  background:
    linear-gradient(rgba(24, 42, 55, 0.025) 1px, transparent 1px),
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
  font-size: 0.58rem;
  font-weight: 800;
  letter-spacing: 0.12em;
}

.intro-block h1 {
  margin: 3px 0 2px;
  color: var(--navy);
  font-family: var(--font-display);
  font-size: 1.18rem;
  letter-spacing: -0.025em;
}

.intro-block p {
  max-width: 270px;
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.7rem;
  line-height: 1.4;
}

.mock-badge {
  flex: none;
  padding: 5px 6px;
  color: #725d20;
  font-size: 0.5rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  background: #fff0ba;
  border: 1px solid #e5cd77;
  border-radius: 4px;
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
  color: #725d20;
  font-size: 0.62rem;
}

.developer-toggle input {
  accent-color: #ad8520;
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
  font-size: 0.85rem;
}

.section-heading span {
  color: var(--ink-muted);
  font: 0.58rem var(--font-mono);
  text-transform: uppercase;
}

.app-footer {
  display: flex;
  justify-content: space-between;
  padding: 9px 14px;
  color: #77838b;
  font: 0.56rem var(--font-mono);
  background: #e8ecee;
  border-top: 1px solid #d5dcdf;
  text-transform: uppercase;
}
</style>
