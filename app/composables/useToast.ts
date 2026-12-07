/* Toasts for the admin: short confirmations that pop up in the corner and
   go away on their own. They live in shared state, so one raised just before
   a navigation (save, then back to the list) still shows on the next page.

   success  confirmations; gone after a few seconds
   warn     it worked, but something needs doing by hand (an email that did
            not send); stays until closed
   Errors are not toasts: they stay next to the form or button that failed. */
export type ToastTone = 'success' | 'warn'
export interface Toast { id: number; text: string; tone: ToastTone }

const LIFE: Record<ToastTone, number> = { success: 6000, warn: 0 }
let seq = 0

export function useToast() {
  const toasts = useState<Toast[]>('admin-toasts', () => [])

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }
  function show(text: string, tone: ToastTone = 'success') {
    const id = ++seq
    // the same message twice in a row (a double click) shows once
    toasts.value = [...toasts.value.filter((t) => t.text !== text), { id, text, tone }].slice(-4)
    if (LIFE[tone] && import.meta.client) setTimeout(() => dismiss(id), LIFE[tone])
    return id
  }

  return {
    toasts,
    dismiss,
    success: (text: string) => show(text, 'success'),
    warn: (text: string) => show(text, 'warn'),
  }
}
