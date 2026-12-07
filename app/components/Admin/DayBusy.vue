<script setup lang="ts">
/* "Already on Sun 20 December": the bookings and blocks holding time on the
   chosen day, so staff can see what they are fitting around. */
import { dayEntries, type LabeledBusy } from '~/utils/availability'
import { fmtDate } from '~/utils/dates'

const props = defineProps<{ date: string; busy: LabeledBusy[] }>()
const entries = computed(() => (props.date ? dayEntries(props.busy, props.date) : []))
</script>

<template>
  <section class="day" aria-live="polite">
    <h4 class="day__k">Already on {{ date ? fmtDate(date) : 'that day' }}</h4>
    <ul v-if="entries.length" class="day__list">
      <li v-for="x in entries" :key="x.key" :class="{ 'day__block': x.block }"><span class="mono day__when">{{ x.when }}</span>{{ x.label }}</li>
    </ul>
    <p v-else class="muted day__none">{{ date ? 'Nothing booked or blocked.' : 'Pick a day on the calendar.' }}</p>
  </section>
</template>

<style scoped>
.day { padding: 12px 14px; border: 1px solid var(--tm-sys-color-outline-variant); border-radius: var(--tm-sys-shape-corner); background: var(--tm-sys-elevation-1-bg); }
.day__k { margin: 0; font-family: var(--tm-sys-type-data-family); font-size: var(--tm-sys-type-data-size-xs); font-weight: 500; letter-spacing: .16em; text-transform: uppercase; color: var(--tm-sys-color-secondary-hover); }
.day__list { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; font-size: 14px; }
.day__list li { display: flex; gap: 10px; align-items: baseline; }
.day__when { flex: none; font-size: var(--tm-sys-type-data-size-xs); color: var(--tm-sys-color-secondary-hover); }
.day__block .day__when { color: var(--tm-sys-color-on-surface-faint); }
.day__none { margin: 6px 0 0; font-size: 14px; }
</style>
