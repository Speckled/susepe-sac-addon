import { readonly, shallowRef } from 'vue'

export type ToastTone = 'info' | 'success' | 'error'

export interface ToastMessage {
  id: number
  tone: ToastTone
  message: string
}

export function useToasts(ttlMs = 5200) {
  const toasts = shallowRef<ToastMessage[]>([])
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  let nextId = 1

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
    const timer = timers.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.delete(id)
    }
  }

  function pushToast(tone: ToastTone, message: string) {
    const id = nextId++
    toasts.value = [...toasts.value, { id, tone, message }]
    timers.set(
      id,
      setTimeout(() => dismiss(id), ttlMs),
    )
  }

  return {
    toasts: readonly(toasts),
    pushToast,
    dismissToast: dismiss,
  }
}
