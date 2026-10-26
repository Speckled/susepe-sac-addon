<script setup lang="ts">
import { computed } from 'vue'
import type { SacSessionState } from '../types/addon'

const props = defineProps<{
  session: Readonly<SacSessionState>
}>()

defineEmits<{
  check: []
}>()

const statusLabel = computed(() => {
  const labels: Record<SacSessionState['status'], string> = {
    idle: 'Não verificada',
    checking: 'Verificando...',
    authenticated: 'Sessão ativa',
    unauthenticated: 'Login necessário',
    expired: 'Sessão expirada',
  }
  return labels[props.session.status]
})
</script>

<template>
  <section class="status-card" aria-labelledby="sac-status-title">
    <div class="status-icon" :data-status="session.status" aria-hidden="true">24</div>
    <div class="status-copy">
      <span id="sac-status-title" class="status-title">Sessão SAC24</span>
      <strong>{{ statusLabel }}</strong>
      <small v-if="session.tabTitle">{{ session.tabTitle }} · {{ session.checkedAt }}</small>
      <small v-else>Abra o SAC24 em uma guia e faça login normalmente.</small>
    </div>
    <button
      class="icon-button"
      type="button"
      :disabled="session.status === 'checking'"
      aria-label="Verificar sessão SAC24"
      @click="$emit('check')"
    >
      ↻
    </button>
  </section>
</template>

<style scoped>
.status-card {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr) 34px;
  gap: 10px;
  align-items: center;
  padding: 13px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-small);
}

.status-icon {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  color: var(--neutral-ink);
  font-family: var(--font-display);
  font-size: var(--fs-xs);
  font-weight: 800;
  background: var(--neutral-soft);
  border-radius: 50%;
}

.status-icon[data-status='authenticated'] {
  color: var(--ok-ink);
  background: var(--ok-soft);
}

.status-icon[data-status='expired'],
.status-icon[data-status='unauthenticated'] {
  color: var(--danger-ink);
  background: var(--danger-soft);
}

.status-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.status-title {
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.status-copy strong {
  margin-top: 1px;
  font-size: var(--fs-md);
}

.status-copy small {
  margin-top: 2px;
  overflow: hidden;
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-button {
  width: 34px;
  height: 34px;
  color: var(--control-ink);
  font-size: 1rem;
  background: var(--neutral-soft);
  border: 0;
  border-radius: var(--radius-sm);
}
</style>
