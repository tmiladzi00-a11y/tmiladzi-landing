<script setup lang="ts">
/* A modal for the admin, on the browser's own <dialog>: it traps focus, closes
   on Escape and hands focus back to whatever opened it. A click on the dimmed
   page behind it closes it too. The content mounts only while it is open, so
   a booking inside loads fresh each time. */
const props = withDefaults(defineProps<{
  open: boolean
  title: string
  /** wide for a booking (two columns), narrow for a short form */
  size?: 'wide' | 'narrow'
}>(), { size: 'wide' })
const emit = defineEmits<{ close: [] }>()

const el = ref<HTMLDialogElement | null>(null)
const id = useId()
/* content can put its actions in the footer: <Teleport :to="inject(DIALOG_FOOTER)" defer> */
const footId = `${id}-foot`
provide(DIALOG_FOOTER, `#${footId}`)

function show(d: HTMLDialogElement) {
  d.showModal()
  openDialogs.value = [...openDialogs.value, d]
}
const untrack = () => { openDialogs.value = openDialogs.value.filter((x) => x !== el.value) }
watch(() => props.open, (open) => {
  const d = el.value
  if (!d) return
  if (open && !d.open) show(d)
  else if (!open && d.open) d.close()
}, { flush: 'post' })
onMounted(() => { if (props.open && el.value) show(el.value) })
onBeforeUnmount(untrack)

/* Escape, the close button and the backdrop all end up here */
function onClose() {
  untrack()
  if (props.open) emit('close')
}
function onClick(e: MouseEvent) { if (e.target === el.value) el.value?.close() }
</script>

<template>
  <dialog ref="el" class="dlg" :class="`dlg--${size}`" :aria-labelledby="id" @close="onClose" @click="onClick">
    <div v-if="open" class="dlg__box">
      <header class="dlg__head">
        <h2 :id="id" class="mono dlg__title">{{ title }}</h2>
        <button type="button" class="dlg__x" aria-label="Close" @click="el?.close()">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
        </button>
      </header>
      <div class="dlg__body">
        <Suspense>
          <slot />
          <template #fallback>
            <!-- the rough shape of a booking, so the dialog does not jump when it arrives -->
            <div class="dlg__wait" role="status" aria-busy="true" aria-label="Loading">
              <i class="bone dlg__b-title" /><i class="bone dlg__b-sub" style="--i: 1" />
              <div class="dlg__b-cards"><i class="bone dlg__b-card" style="--i: 2" /><i v-if="size === 'wide'" class="bone dlg__b-card" style="--i: 3" /></div>
            </div>
          </template>
        </Suspense>
      </div>
      <div :id="footId" class="dlg__foot" />
    </div>
  </dialog>
</template>

<style scoped>
.dlg {
  padding: 0; border: 1px solid var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner);
  background: var(--tm-sys-color-surface); color: var(--tm-sys-color-on-surface);
  width: min(920px, calc(100vw - 32px)); max-height: calc(100dvh - 48px); overflow: hidden;
}
.dlg--narrow { width: min(520px, calc(100vw - 32px)); }
.dlg::backdrop { background: var(--tm-sys-color-scrim); backdrop-filter: blur(3px); }
.dlg[open] { animation: dlg-in var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-decelerate); }
@keyframes dlg-in { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) { .dlg[open] { animation: none; } }
.dlg__box { display: flex; flex-direction: column; max-height: calc(100dvh - 48px); }
.dlg__head {
  display: flex; align-items: center; justify-content: space-between; gap: var(--tm-sys-space-4);
  padding: 12px 12px 12px var(--tm-sys-space-5); border-bottom: 1px solid var(--tm-sys-color-outline-variant);
  background: var(--tm-sys-elevation-2-bg);
}
.dlg__title { margin: 0; font-size: var(--tm-sys-type-data-size-sm); font-weight: 500; letter-spacing: .14em; text-transform: uppercase; color: var(--tm-sys-color-secondary-hover); }
.dlg__x {
  display: grid; place-items: center; width: 36px; height: 36px; flex: none; cursor: pointer;
  background: transparent; color: var(--tm-sys-color-on-surface-variant); border: 1px solid transparent; border-radius: var(--tm-sys-shape-corner);
}
.dlg__x:hover { color: var(--tm-sys-color-on-surface); border-color: var(--tm-sys-color-outline); }
.dlg__x:focus-visible { outline: 2px solid var(--tm-sys-color-focus); outline-offset: 1px; }
.dlg__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--tm-sys-space-5); }
.dlg__wait { display: grid; gap: 10px; }
.dlg__b-title { width: min(420px, 70%); height: 26px; }
.dlg__b-sub { width: min(260px, 45%); }
.dlg__b-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: var(--tm-sys-space-4); margin-top: var(--tm-sys-space-4); }
.dlg__b-card { height: 300px; border-radius: var(--tm-sys-shape-corner); opacity: .5; }
.dlg__foot { flex: none; border-top: 1px solid var(--tm-sys-color-outline-variant); background: var(--tm-sys-elevation-2-bg); padding: 12px var(--tm-sys-space-5); }
.dlg__foot:empty { display: none; }
@media (max-width: 600px) {
  /* phones: a sheet that fills the screen */
  .dlg, .dlg--narrow { width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh; border: 0; border-radius: 0; margin: 0; }
  .dlg__box { max-height: 100dvh; height: 100%; }
  .dlg__body { padding: var(--tm-sys-space-4); padding-bottom: calc(var(--tm-sys-space-5) + env(safe-area-inset-bottom)); }
  .dlg__body:has(+ .dlg__foot:not(:empty)) { padding-bottom: var(--tm-sys-space-4); }
  .dlg__foot { padding: 10px var(--tm-sys-space-4) calc(10px + env(safe-area-inset-bottom)); }
}
</style>
