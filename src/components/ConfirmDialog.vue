<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, shallowRef, watch, useTemplateRef } from 'vue'

const props = defineProps<{
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const confirmButtonRef = useTemplateRef<HTMLButtonElement>('confirmButton')
const backdropRef = useTemplateRef<HTMLElement>('backdrop')
const lastFocused = shallowRef<HTMLElement | null>(null)

function onKeydown(event: KeyboardEvent) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel')
    return
  }
  if (event.key === 'Tab' && backdropRef.value) {
    const focusable = backdropRef.value.querySelectorAll<HTMLElement>('button')
    if (focusable.length === 0) return
    const first = focusable[0]!
    const last = focusable[focusable.length - 1]!
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      lastFocused.value = document.activeElement as HTMLElement | null
      await nextTick()
      confirmButtonRef.value?.focus()
    } else {
      lastFocused.value?.focus()
    }
  },
)

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" ref="backdrop" class="confirm-backdrop" @click.self="$emit('cancel')">
      <div class="confirm-dialog" role="alertdialog" aria-modal="true" :aria-label="title">
        <h2>{{ title }}</h2>
        <p>{{ message }}</p>
        <div class="confirm-actions">
          <button type="button" class="cancel-button" @click="$emit('cancel')">
            {{ cancelLabel ?? 'Cancelar' }}
          </button>
          <button ref="confirmButton" type="button" class="confirm-button" @click="$emit('confirm')">
            {{ confirmLabel ?? 'Confirmar' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--scrim);
}

.confirm-dialog {
  width: min(320px, 100%);
  padding: 16px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-panel);
}

.confirm-dialog h2 {
  margin: 0 0 6px;
  color: var(--ink);
  font-family: var(--font-display);
  font-size: var(--fs-md);
}

.confirm-dialog p {
  margin: 0 0 14px;
  color: var(--ink-muted);
  font-size: var(--fs-xs);
  line-height: 1.45;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.cancel-button,
.confirm-button {
  min-height: 34px;
  padding: 8px 12px;
  font-size: var(--fs-xs);
  font-weight: 700;
  border-radius: var(--radius-sm);
}

.cancel-button {
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--line-strong);
}

.confirm-button {
  color: var(--on-blue);
  background: var(--blue);
  border: 0;
}
</style>
