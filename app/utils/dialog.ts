import type { InjectionKey } from 'vue'

/** The CSS selector of the open admin dialog's footer, for content that teleports its actions there. */
export const DIALOG_FOOTER: InjectionKey<string> = Symbol('dialog-footer')
