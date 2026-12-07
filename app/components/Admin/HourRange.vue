<script setup lang="ts">
/* Pick a run of whole hours on one day: click the first hour, then the last.
   Hours already held (a booking, another block) are crossed out, and a run
   cannot reach across one: clicking past it starts a new run instead. */
import { STUDIO_TZ_LABEL } from '~/utils/availability'

const props = withDefaults(defineProps<{
  /** hour starts, "07:00" … "17:00" */
  hours: readonly string[]
  taken?: string[]
  from: string
  until: string
  legend?: string
}>(), { taken: () => [], legend: 'Hours' })
const emit = defineEmits<{ 'update:from': [t: string]; 'update:until': [t: string] }>()

const next = (t: string) => String(Number(t.slice(0, 2)) + 1).padStart(2, '0') + ':00'
/* the first click of a run, waiting for its last hour */
const anchor = ref<string | null>(null)

function pick(t: string) {
  const set = (a: string, b: string) => { emit('update:from', a); emit('update:until', next(b)) }
  if (anchor.value === null) { set(t, t); anchor.value = t; return }
  const [lo, hi] = anchor.value < t ? [anchor.value, t] : [t, anchor.value]
  if (props.hours.some((h) => h >= lo && h <= hi && props.taken.includes(h))) { set(t, t); anchor.value = t; return }
  set(lo, hi); anchor.value = null
}
/* a new day or a cleared range starts over */
watch(() => [props.from, props.until], ([f]) => { if (!f) anchor.value = null })

const inRun = (t: string) => !!props.from && t >= props.from && t < props.until
const hoursLong = computed(() => (props.from && props.until ? Number(props.until.slice(0, 2)) - Number(props.from.slice(0, 2)) : 0))
</script>

<template>
  <fieldset class="hrange">
    <legend class="h4 hrange__h">{{ legend }}</legend>
    <p class="muted hrange__hint">Click the first hour, then the last. Crossed hours are already booked or blocked.</p>
    <div class="hrange__grid">
      <button
        v-for="t in hours" :key="t" type="button" class="slot"
        :class="{ 'slot--on': inRun(t), 'slot--anchor': anchor === t, 'slot--taken': taken.includes(t) }"
        :aria-pressed="inRun(t)" :disabled="taken.includes(t)"
        :aria-label="`${t} to ${next(t)}${taken.includes(t) ? ', already taken' : ''}`"
        @click="pick(t)"
      >{{ t }}</button>
    </div>
    <p class="mono hrange__note" aria-live="polite">
      <template v-if="from"><strong class="hrange__pick">{{ from }} – {{ until }} · {{ hoursLong }} h</strong><template v-if="anchor"> · now click the last hour</template> · </template>{{ STUDIO_TZ_LABEL }}
    </p>
  </fieldset>
</template>

<style scoped>
.hrange { border: 0; padding: 0; margin: 0; min-width: 0; }
.hrange__h { margin: 0; padding: 0; }
.hrange__hint { margin: var(--tm-sys-space-2) 0 0; font-size: 14px; }
.hrange__grid { display: flex; flex-wrap: wrap; gap: var(--tm-sys-space-2); margin-top: var(--tm-sys-space-4); }
.hrange__note { margin: var(--tm-sys-space-3) 0 0; font-size: 10.5px; }
.hrange__pick { color: var(--tm-sys-color-on-surface); font-weight: 500; }
.slot {
  --_layer: var(--tm-sys-color-on-surface);
  font-family: var(--tm-sys-type-data-family); font-size: 11.5px; letter-spacing: .08em;
  padding: 9px 14px; min-height: 38px; display: inline-flex; align-items: center;
  border: 1px solid var(--tm-sys-color-outline); background: none; border-radius: var(--tm-sys-shape-corner);
  cursor: pointer; color: var(--tm-sys-color-on-surface-variant);
  transition: background var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard), border-color var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard), color var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard);
}
.slot:hover:not(:disabled) { border-color: var(--tm-sys-color-primary-container); color: var(--tm-sys-color-on-surface); background: color-mix(in srgb, var(--_layer) var(--tm-sys-state-hover), transparent); }
.slot:focus-visible { outline: 2px solid var(--tm-sys-color-focus); outline-offset: 3px; }
.slot--on, .slot--on:hover:not(:disabled) { background: var(--tm-sys-color-secondary); border-color: var(--tm-sys-color-secondary); color: var(--tm-sys-color-on-secondary); font-weight: 500; }
.slot--anchor { box-shadow: 0 0 0 2px var(--tm-sys-color-surface), 0 0 0 3px var(--tm-sys-color-secondary-hover); }
.slot--taken, .slot--taken:hover {
  cursor: not-allowed; color: var(--tm-sys-color-on-surface-faint); border-color: var(--tm-sys-color-outline-variant);
  text-decoration: line-through; background: transparent;
  background-image: repeating-linear-gradient(135deg, rgba(200, 122, 69, .22) 0 1px, transparent 1px 5px);
}
</style>
