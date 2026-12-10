<script setup lang="ts">
/* A dropdown in the site's own look, in every browser. A native <select> only
   takes the site's styling where `appearance: base-select` exists (newer
   Chrome); Safari and Firefox open the system menu. This is a button and a
   listbox on the top layer instead, following the "select-only combobox"
   pattern: focus stays on the button, the arrow keys move through the list,
   Enter or Space picks, Escape closes, and typing jumps to an option. */
type Option = { value: string; label: string; disabled?: boolean }
const props = defineProps<{
  modelValue: string
  options: readonly (string | Option)[]
  /** id for the button, so a <label for> can point at it */
  id?: string
  /** shown, faint, while nothing is chosen */
  placeholder?: string
  disabled?: boolean
  /** a short trigger for tables and rows (36px high) */
  compact?: boolean
}>()
/* aria-invalid, aria-describedby and the like belong on the button, which is
   what a screen reader is on (FormField passes them through its slot) */
defineOptions({ inheritAttrs: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const opts = computed<Option[]>(() => props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)))
const uid = useId()
const listId = `${uid}-list`
const optId = (i: number) => `${uid}-o${i}`
const btn = ref<HTMLButtonElement | null>(null)
const list = ref<HTMLElement | null>(null)
const open = ref(false)
const active = ref(-1)
const current = computed(() => opts.value.find((o) => o.value === props.modelValue))

/* below the button, or above it when there is no room; kept inside the window */
function place() {
  const b = btn.value, el = list.value
  if (!b || !el) return
  const r = b.getBoundingClientRect()
  el.style.minWidth = `${r.width}px`
  const h = el.offsetHeight
  const below = window.innerHeight - r.bottom
  el.style.top = `${below < h + 8 && r.top > below ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`
  el.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 8))}px`
}
function scrollActive() {
  nextTick(() => list.value?.querySelector<HTMLElement>(`#${CSS.escape(optId(active.value))}`)?.scrollIntoView({ block: 'nearest' }))
}
function show() {
  if (open.value || props.disabled) return
  open.value = true
  active.value = Math.max(0, opts.value.findIndex((o) => o.value === props.modelValue))
  nextTick(() => {
    list.value?.showPopover?.() // top layer: above dialogs and sticky bars; a plain fixed box without popover support
    place()
    scrollActive()
  })
}
function hide(refocus = true) {
  if (!open.value) return
  open.value = false
  if (list.value?.matches?.(':popover-open')) list.value.hidePopover()
  if (refocus) btn.value?.focus()
}
function choose(i: number) {
  const o = opts.value[i]
  if (!o || o.disabled) return
  emit('update:modelValue', o.value)
  hide()
}
function move(step: number) {
  const n = opts.value.length
  let i = active.value
  for (let k = 0; k < n; k++) {
    i = (i + step + n) % n
    if (!opts.value[i]!.disabled) break
  }
  active.value = i
  scrollActive()
}

/* typing "1" then "4" jumps to 14:00 */
let typed = ''
let typedAt = 0
function typeAhead(ch: string) {
  const now = Date.now()
  typed = now - typedAt > 600 ? ch : typed + ch
  typedAt = now
  const i = opts.value.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.toLowerCase()))
  if (i < 0) return
  active.value = i
  if (open.value) scrollActive()
  else emit('update:modelValue', opts.value[i]!.value)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (!open.value) show()
    else move(e.key === 'ArrowDown' ? 1 : -1)
  } else if (e.key === 'Home' || e.key === 'End') {
    if (!open.value) return
    e.preventDefault()
    active.value = e.key === 'Home' ? -1 : opts.value.length
    move(e.key === 'Home' ? 1 : -1)
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (open.value) choose(active.value)
    else show()
  } else if (e.key === 'Escape') {
    if (open.value) { e.preventDefault(); e.stopPropagation(); hide() } // inside a dialog, close the list, not the dialog
  } else if (e.key === 'Tab') {
    hide(false)
  } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
    typeAhead(e.key)
  }
}

/* a press anywhere else closes it; scrolling moves it with its button */
function onPointerDown(e: PointerEvent) {
  const t = e.target as Node
  if (!btn.value?.contains(t) && !list.value?.contains(t)) hide(false)
}
function onScroll(e: Event) { if (!list.value?.contains(e.target as Node)) place() }
watch(open, (on) => {
  if (on) {
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', place)
  } else {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', place)
  }
})
onBeforeUnmount(() => { if (open.value) hide(false) })
</script>

<template>
  <span class="sm" :class="{ 'sm--compact': compact, 'sm--open': open }">
    <button
      v-bind="$attrs" :id="id" ref="btn" type="button" class="sm__btn" role="combobox" :disabled="disabled"
      aria-haspopup="listbox" :aria-expanded="open" :aria-controls="listId"
      :aria-activedescendant="open && active >= 0 ? optId(active) : undefined"
      @click="open ? hide() : show()" @keydown="onKey"
    >
      <span class="sm__val" :class="{ 'sm__val--empty': !current?.label }">{{ current?.label || placeholder }}</span>
      <!-- the same small filled triangle as the site's other dropdowns -->
      <svg class="sm__chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M0 0h10L5 6z" fill="currentColor" /></svg>
    </button>
    <ul :id="listId" ref="list" popover="manual" role="listbox" class="sm__list" :class="{ 'sm__list--open': open }" tabindex="-1" @mousedown.prevent>
      <li
        v-for="(o, i) in opts" :id="optId(i)" :key="o.value" role="option"
        class="sm__opt" :class="{ 'sm__opt--active': i === active, 'sm__opt--on': o.value === modelValue }"
        :aria-selected="o.value === modelValue" :aria-disabled="o.disabled || undefined"
        @pointermove="!o.disabled && (active = i)" @click="choose(i)"
      >
        <span>{{ o.label }}</span>
        <svg v-if="o.value === modelValue" class="sm__tick" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5l2.3 2.3 4.7-5.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </li>
    </ul>
  </span>
</template>

<style scoped>
.sm { position: relative; display: block; width: 100%; }
.sm--compact { display: inline-block; width: auto; }
/* the trigger: the same box as the site's form fields */
.sm__btn {
  display: inline-flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;
  min-height: var(--tm-sys-density-control-h); padding: 10px 12px 10px 13px; cursor: pointer; text-align: left;
  background: var(--tm-sys-color-surface); color: var(--tm-sys-color-on-surface);
  border: 1px solid var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner);
  font-family: var(--tm-sys-type-data-family); font-size: 13px; letter-spacing: .04em;
  transition: border-color var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard);
}
.sm--compact .sm__btn { min-height: 36px; padding: 6px 10px 6px 12px; }
.sm__btn:hover:not(:disabled) { border-color: var(--tm-sys-color-primary-container); }
.sm__btn:focus-visible, .sm--open .sm__btn { outline: none; border-color: var(--tm-sys-color-primary); }
.sm__btn[aria-invalid="true"] { border-color: var(--tm-sys-color-error); }
.sm__btn:disabled { cursor: not-allowed; opacity: .55; }
/* a long choice ends in an ellipsis on the button; the list shows it whole */
.sm__val { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sm__val--empty { color: var(--tm-sys-color-on-surface-faint); }
.sm__chev { flex: none; color: var(--tm-sys-color-on-surface-faint); transition: transform var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard); }
.sm--open .sm__chev { transform: rotate(180deg); color: var(--tm-sys-color-primary-hover); }

/* the open list: a raised surface with a hairline and the green highlight */
.sm__list {
  position: fixed; inset: auto; margin: 0; z-index: 200;
  list-style: none; padding: 4px; max-height: min(320px, 50vh); max-width: calc(100vw - 16px); overflow-y: auto;
  background: var(--tm-sys-elevation-3-bg); border: 1px solid var(--tm-sys-elevation-3-line);
  border-radius: var(--tm-sys-shape-corner); color: var(--tm-sys-color-on-surface);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .45);
}
.sm__list:not(.sm__list--open) { display: none; }
.sm__list--open { animation: sm-in var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard); }
@keyframes sm-in { from { opacity: 0; transform: translateY(-4px); } }
.sm__opt {
  display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: var(--tm-sys-shape-corner);
  font-family: var(--tm-sys-type-data-family); font-size: 13px; letter-spacing: .04em; line-height: 1.4; cursor: pointer;
}
@media (pointer: coarse) { .sm__opt { padding: 12px; } } /* a finger-sized row on phones */
.sm__opt--active { background: color-mix(in srgb, var(--tm-sys-color-on-surface) var(--tm-sys-state-hover), transparent); }
.sm__opt--on { color: var(--tm-sys-color-primary-hover); background: var(--tm-sys-color-primary-tint); }
.sm__opt--on.sm__opt--active { background: color-mix(in srgb, var(--tm-sys-color-primary) 14%, transparent); }
.sm__opt[aria-disabled="true"] { color: var(--tm-sys-color-on-surface-faint); cursor: default; background: transparent; }
.sm__tick { margin-left: auto; color: var(--tm-sys-color-primary-hover); }
@media (prefers-reduced-motion: reduce) { .sm__list--open { animation: none; } .sm__chev { transition: none; } }
</style>
