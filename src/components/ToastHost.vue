<script setup lang="ts">
import type { ToastMessage } from '../composables/useToasts'

defineProps<{
  toasts: readonly ToastMessage[]
}>()

defineEmits<{
  dismiss: [id: number]
}>()
</script>

<template>
  <Teleport to="body">
    <div class="toast-host" aria-live="polite">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast"
          :data-tone="toast.tone"
          :role="toast.tone === 'error' ? 'alert' : 'status'"
        >
          <p>{{ toast.message }}</p>
          <button type="button" class="toast-close" aria-label="Fechar aviso" @click="$emit('dismiss', toast.id)">
            ×
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-host {
  position: fixed;
  right: 10px;
  bottom: 10px;
  left: 10px;
  z-index: 80;
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
}

.toast {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: start;
  padding: 10px 12px;
  pointer-events: auto;
  background: var(--paper);
  border: 1px solid var(--line-strong);
  border-left-width: 3px;
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-panel);
}

.toast[data-tone='success'] {
  border-left-color: var(--ok-ink);
}

.toast[data-tone='error'] {
  border-left-color: var(--danger-ink);
}

.toast[data-tone='info'] {
  border-left-color: var(--blue);
}

.toast p {
  margin: 0;
  color: var(--ink);
  font-size: var(--fs-xs);
  line-height: 1.35;
}

.toast-close {
  width: 24px;
  height: 24px;
  padding: 0;
  color: var(--ink-muted);
  font-size: 1rem;
  line-height: 1;
  background: transparent;
  border: 0;
  border-radius: 4px;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
