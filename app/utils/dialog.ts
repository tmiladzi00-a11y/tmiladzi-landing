import { shallowRef, type InjectionKey } from 'vue'

/** The CSS selector of the open admin dialog's footer, for content that teleports its actions there. */
export const DIALOG_FOOTER: InjectionKey<string> = Symbol('dialog-footer')

/** Admin dialogs open right now, innermost last. Toasts move into the top one:
    a modal dialog makes the rest of the page inert, so a toast outside it
    could be seen but not closed, and screen readers would skip it. */
export const openDialogs = shallowRef<HTMLDialogElement[]>([])
