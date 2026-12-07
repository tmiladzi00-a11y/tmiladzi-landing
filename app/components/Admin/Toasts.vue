<script setup lang="ts">
/* Where useToast() messages appear: bottom right, full width on a phone.
   The stack is a manual popover so it sits in the top layer, above an open
   dialog and its backdrop. While a dialog is open the stack moves inside it:
   the page behind a modal dialog is inert, so a toast left there could be
   seen but not closed, and screen readers would skip it. */
import { openDialogs } from '~/utils/dialog'

const { toasts, dismiss } = useToast()
const host = ref<HTMLElement | null>(null)
const target = computed(() => openDialogs.value.at(-1) ?? 'body')

function raise() {
  const el = host.value
  if (!el?.showPopover) return // no popover support: it is a plain fixed box
  if (el.matches(':popover-open')) el.hidePopover()
  el.showPopover()
}
function lower() {
  const el = host.value
  if (!toasts.value.length && el?.hidePopover && el.matches(':popover-open')) el.hidePopover()
}
watch(() => toasts.value.map((t) => t.id).join(), (now, before) => {
  if (toasts.value.length && now.length >= (before?.length ?? 0)) nextTick(raise)
})
/* moving it in or out of a dialog takes it out of the document, which closes it */
watch(target, () => nextTick(() => { if (toasts.value.length) raise() }), { flush: 'post' })
onMounted(() => { if (toasts.value.length) raise() })
</script>

<template>
  <Teleport :to="target">
  <div ref="host" popover="manual" class="toasts">
    <TransitionGroup tag="ol" name="toast" class="toasts__list" @after-leave="lower">
      <li v-for="t in toasts" :key="t.id" class="toast" :class="`toast--${t.tone}`" :role="t.tone === 'warn' ? 'alert' : 'status'">
        <svg class="toast__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path v-if="t.tone === 'success'" d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <g v-else fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 5.5v5.5" /><circle cx="10" cy="14.5" r=".6" fill="currentColor" /></g>
        </svg>
        <p class="toast__text">{{ t.text }}</p>
        <button type="button" class="toast__x" aria-label="Dismiss" @click="dismiss(t.id)">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
        </button>
      </li>
    </TransitionGroup>
  </div>
  </Teleport>
</template>

<style scoped>
/* undo the popover's own centred box */
.toasts {
  position: fixed; inset: auto var(--tm-sys-space-5) var(--tm-sys-space-5) auto; margin: 0; padding: 0; border: 0;
  background: transparent; overflow: visible; width: min(420px, calc(100vw - 2 * var(--tm-sys-space-5)));
  z-index: 100; pointer-events: none;
}
.toasts__list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--tm-sys-space-2); }
.toast {
  pointer-events: auto; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: var(--tm-sys-space-3);
  padding: 12px 12px 12px 14px; border: 1px solid var(--tm-sys-elevation-3-line); border-left: 3px solid var(--accent);
  border-radius: var(--tm-sys-shape-corner); background: var(--tm-sys-elevation-3-bg); color: var(--tm-sys-color-on-surface);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .45);
}
.toast--success { --accent: var(--tm-sys-color-primary); }
.toast--warn { --accent: var(--tm-sys-color-secondary); }
.toast__icon { margin-top: 2px; color: var(--accent); }
.toast--success .toast__icon { color: var(--tm-sys-color-primary-hover); }
.toast--warn .toast__icon { color: var(--tm-sys-color-secondary-hover); }
.toast__text { margin: 0; font-size: 14.5px; line-height: 1.45; overflow-wrap: anywhere; }
.toast__x {
  display: grid; place-items: center; width: 26px; height: 26px; margin: -3px -3px 0 0; padding: 0; border: 0; border-radius: var(--tm-sys-shape-corner);
  background: none; color: var(--tm-sys-color-on-surface-faint); cursor: pointer;
}
.toast__x:hover { color: var(--tm-sys-color-on-surface); background: color-mix(in srgb, var(--tm-sys-color-on-surface) var(--tm-sys-state-hover), transparent); }
.toast__x:focus-visible { outline: 2px solid var(--tm-sys-color-focus); outline-offset: 1px; }

.toast-enter-active { transition: opacity var(--tm-sys-motion-duration-medium-1) var(--tm-sys-motion-easing-emphasized), transform var(--tm-sys-motion-duration-medium-1) var(--tm-sys-motion-easing-emphasized); }
.toast-leave-active { transition: opacity var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-accelerate); }
.toast-move { transition: transform var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard); }
.toast-enter-from { opacity: 0; transform: translateY(12px); }
.toast-leave-to { opacity: 0; }

@media (max-width: 640px) {
  .toasts { inset: auto var(--tm-sys-space-3) var(--tm-sys-space-3); width: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active, .toast-move { transition: none; }
}
</style>
