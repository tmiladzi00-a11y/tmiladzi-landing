<script setup lang="ts">
import type { Block, Booking } from '~/utils/booking'
import { depositState, sessionRange } from '~/utils/booking'
import { refDebounced } from '@vueuse/core'
import type { Errors } from '~/utils/catalog'
import { fmtDate } from '~/utils/dates'
import { studioMs, type LabeledBusy } from '~/utils/availability'
import { fmtMoney } from '~/utils/money'

definePageMeta({ layout: 'admin', viewTransition: false }) // see layouts/admin.vue
useHead({ title: 'Bookings' })

type View = 'calendar' | 'pending' | 'deposit' | 'upcoming' | 'past' | 'closed'
const VIEWS: [View, string][] = [['calendar', 'Calendar'], ['pending', 'Waiting'], ['deposit', 'Awaiting deposit'], ['upcoming', 'Upcoming'], ['past', 'Past'], ['closed', 'Declined & cancelled']]
const route = useRoute()
const view = computed<View>(() => VIEWS.find(([v]) => v === route.query.view)?.[0] ?? 'calendar')

/* search across every booking by name, phone, email or reference */
const search = ref('')
const q = refDebounced(computed(() => search.value.trim()), 300)
const searching = computed(() => q.value.length >= 2)

/* the calendar tab still loads the waiting list: its counts are the tab badges.
   Each answer remembers which tab and search it is for, so another tab's rows
   are never shown under this one while it loads. */
const listKey = computed(() => `${view.value === 'calendar' ? 'pending' : view.value}|${searching.value ? q.value : ''}`)
const { data: res, refresh } = await useAsyncData('admin-bookings', async () => {
  const key = listKey.value
  const r = await adminCall<{ bookings: Booking[]; counts: { pending: number; deposit: number; overdue: number }; clash: Record<string, string[]> }>(
    `/api/admin/bookings?view=${view.value === 'calendar' ? 'pending' : view.value}` + (searching.value ? `&q=${encodeURIComponent(q.value)}` : ''))
  return { ...r, key }
}, { watch: [view, q] })
const listLoading = computed(() => res.value?.key !== listKey.value)
const list = computed(() => res.value?.data?.bookings ?? [])
const counts = computed(() => res.value?.data?.counts)
const badge = (v: View) => (v === 'pending' ? counts.value?.pending : v === 'deposit' ? counts.value?.deposit : 0)

const toast = useToast()

const when = (b: Booking) => b.status === 'approved' && b.approvedHours
  ? sessionRange(b.date, b.start, b.approvedHours)
  : `from ${b.start} · asked ${b.requestedHours} h`
const created = (s: string) => new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z').toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/* ---------- every list, the calendar and search open a booking in a dialog ---------- */
const openRef = ref('')
function openRow(e: MouseEvent, ref: string) {
  // ctrl/cmd/shift/middle click still opens the booking's page in a new tab
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  openRef.value = ref
}
async function decided() {
  openRef.value = ''
  await refreshNuxtData(['admin-bookings', 'admin-counts', 'admin-calendar'])
}
watch(view, () => { openRef.value = '' })

/* ---------- block time by hand: phone bookings, days off ---------- */
const blocking = ref(false)
const { data: blocksRes, refresh: refreshBlocks } = await useAsyncData('admin-blocks', () => adminCall<Block[]>('/api/admin/blocks'))
const blocks = computed(() => blocksRes.value?.data ?? [])
const bf = reactive({ date: '', allDay: true, start: '', end: '', reason: '' })
const blockErr = ref<Errors>({})
const blockFormErr = ref('')
const adding = ref(false)

/* what already holds time, so a block never lands on a booking */
const { data: busyRes, refresh: refreshBusy, status: busyStatus } = await useAsyncData('admin-busy',
  () => adminCall<{ busy: LabeledBusy[]; hours: string[] }>('/api/admin/busy'), { immediate: false })
const busy = computed(() => busyRes.value?.data?.busy ?? [])
const hours = computed(() => busyRes.value?.data?.hours ?? [])
const HOUR = 3_600_000
const heldHours = computed(() => (bf.date
  ? hours.value.filter((h) => { const s = studioMs(bf.date, h); return busy.value.some((x) => x.s < s + HOUR && x.e > s) })
  : []))
/* a day off is refused over a booking; over another block it is fine */
const dayBooked = computed(() => {
  if (!bf.date) return []
  const s = studioMs(bf.date, '00:00')
  return busy.value.filter((x) => x.kind === 'booking' && x.s < s + 24 * HOUR && x.e > s)
})
watch(() => bf.date, () => {
  if (bf.start && heldHours.value.some((h) => h >= bf.start && h < bf.end)) { bf.start = ''; bf.end = '' }
})
const blockReady = computed(() => !!bf.date && (bf.allDay ? !dayBooked.value.length : !!bf.start && !!bf.end))

async function addBlock() {
  adding.value = true
  const r = await adminCall<Block[]>('/api/admin/blocks', {
    method: 'POST',
    body: { date: bf.date, start: bf.allDay ? '00:00' : bf.start, end: bf.allDay ? '24:00' : bf.end, reason: bf.reason },
  })
  adding.value = false
  if (r.error) { blockErr.value = r.fields ?? {}; blockFormErr.value = r.error; return }
  blockErr.value = {}; blockFormErr.value = ''
  toast.success(`Blocked ${fmtDate(bf.date)}, ${bf.allDay ? 'all day' : `${bf.start} – ${bf.end}`}.`)
  bf.reason = ''; bf.date = ''
  blocking.value = false
  bf.start = ''; bf.end = ''
  await Promise.all([refreshBlocks(), refreshBusy(), cal.value?.refresh()])
}
async function removeBlock(b: Block) {
  const r = await adminCall(`/api/admin/blocks/${b.id}`, { method: 'DELETE' })
  blockFormErr.value = r.error ?? ''
  await Promise.all([refreshBlocks(), refreshBusy(), cal.value?.refresh()])
}
/* "Block time this day" on the calendar opens the form with that day filled in */
const cal = ref<{ refresh: () => Promise<void> } | null>(null)
function openBlock(date = '') {
  bf.date = date
  blockErr.value = {}; blockFormErr.value = ''
  blocking.value = true
  refreshBusy()
}
const blockTime = (b: Block) => (b.start === '00:00' && b.end === '24:00' ? 'All day' : `${b.start} – ${b.end}`)
</script>

<template>
  <div>
    <h1 class="display h3 h">Bookings</h1>
    <p class="muted p">Requests from the booking page wait here until you accept or decline them. Accepting one
      sets how long the session runs and takes that time off the calendar. Pick a day on the calendar to see its schedule.</p>

    <nav class="tabs" aria-label="Bookings">
      <NuxtLink v-for="[v, label] in VIEWS" :key="v" :to="{ query: { view: v } }" class="tab" :class="{ 'tab--on': view === v }" :aria-current="view === v ? 'page' : undefined">
        {{ label }}<span v-if="badge(v)" class="tab__n" :class="{ 'tab__n--late': v === 'deposit' && counts?.overdue }" :title="v === 'deposit' && counts?.overdue ? `${counts.overdue} past the 72-hour hold` : undefined">{{ badge(v) }}</span>
      </NuxtLink>
    </nav>
    <div class="find">
      <label for="find" class="sr-only">Search bookings</label>
      <input id="find" v-model="search" type="search" placeholder="Search by name, phone, email or reference" autocomplete="off">
      <span v-if="searching" class="mono find__n" role="status">{{ listLoading ? 'Searching…' : `${list.length} found` }}</span>
      <BaseButton size="sm" class="find__block" @click="openBlock()">Block time</BaseButton>
    </div>

    <AdminBookingCalendar v-if="view === 'calendar' && !searching" ref="cal" @block="openBlock" @open="openRef = $event" />
    <ul v-else-if="listLoading" class="rows rows--wait" aria-busy="true" aria-label="Loading bookings">
      <li v-for="i in 4" :key="i" class="bkrow" :style="{ '--i': i }">
        <span class="bkrow__main"><i class="bone bone--xs" /><i class="bone bone--lg" /><i class="bone bone--md" /></span>
        <i class="bone bone--sm" />
        <i class="bone bone--chip" />
      </li>
    </ul>
    <p v-else-if="res?.error" class="err" role="alert">{{ res.error }}</p>
    <p v-else-if="!list.length" class="muted empty">{{ searching ? `No bookings match “${q}”.` : view === 'pending' ? 'Nothing waiting. New requests appear here.' : view === 'deposit' ? 'No deposits outstanding.' : 'Nothing here yet.' }}</p>
    <ul v-else class="rows">
      <li v-for="b in list" :key="b.ref" class="bkrow">
        <a :href="`/admin/bookings/${b.ref}`" class="bkrow__main" aria-haspopup="dialog" @click="openRow($event, b.ref)">
          <span class="mono bkrow__ref">{{ b.ref }}</span>
          <span class="bkrow__when"><b>{{ fmtDate(b.date) }}</b> · {{ when(b) }}</span>
          <span class="bkrow__who">{{ b.name }} · {{ b.packageName }}</span>
        </a>
        <span class="num bkrow__total">{{ b.total ? 'K' + fmtMoney(b.total) : 'On request' }}</span>
        <span v-if="res?.data?.clash[b.ref]" class="chip chip--warn" :title="res.data.clash[b.ref]!.join('\n')">Clashes</span>
        <span v-else-if="view === 'pending' && !searching" class="mono bkrow__age">{{ created(b.createdAt) }}</span>
        <span v-else-if="depositState(b) === 'overdue'" class="chip chip--late">Deposit overdue</span>
        <span v-else-if="depositState(b) === 'due'" class="chip chip--warn">Deposit due</span>
        <span v-else class="chip" :class="`chip--${b.status}`">{{ b.status === 'pending' ? 'waiting' : b.status }}</span>
      </li>
    </ul>

    <AdminDialog :open="!!openRef" :title="openRef" @close="openRef = ''">
      <AdminBookingDetail :key="openRef" :booking-ref="openRef" in-dialog @done="decided" />
    </AdminDialog>

    <AdminDialog :open="blocking" title="Block time" @close="blocking = false">
      <div class="blocks">
        <p class="muted sec__p">For bookings taken by phone, and days the studio is closed. Blocked time cannot be booked on the site,
          and a block cannot go over a confirmed booking.</p>
        <form class="bpick" novalidate @submit.prevent="addBlock">
          <div>
            <BookingAvailabilityCalendar v-model="bf.date" :busy="busy" :slots="hours" :loading="busyStatus === 'pending' && !busyRes" selected-label="To block" />
            <p v-if="blockErr.date" class="err" role="alert">{{ blockErr.date }}</p>
          </div>
          <div class="bpick__side">
            <AdminDayBusy :date="bf.date" :busy="busy" />
            <div class="seg" role="radiogroup" aria-label="How much of the day">
              <button type="button" role="radio" class="seg__b" :aria-checked="bf.allDay" @click="bf.allDay = true">All day</button>
              <button type="button" role="radio" class="seg__b" :aria-checked="!bf.allDay" @click="bf.allDay = false">Some hours</button>
            </div>
            <p v-if="bf.allDay && dayBooked.length" class="err" role="alert">
              {{ dayBooked.map((x) => x.label.split(' · ')[0]).join(', ') }} {{ dayBooked.length === 1 ? 'is' : 'are' }} booked that day, so it cannot be blocked whole. Block the hours around {{ dayBooked.length === 1 ? 'it' : 'them' }} instead.
            </p>
            <AdminHourRange v-if="!bf.allDay" v-model:from="bf.start" v-model:until="bf.end" :hours="hours" :taken="heldHours" legend="Which hours" />
            <FormField id="b-reason" label="Note (staff only)">
              <input id="b-reason" v-model="bf.reason" placeholder="e.g. Phone booking: Banda wedding">
            </FormField>
            <div><BaseButton variant="copper" type="submit" :disabled="adding || !blockReady">{{ adding ? 'Blocking…' : 'Block it' }}</BaseButton></div>
            <p v-if="blockFormErr" class="err" role="alert">{{ blockFormErr }}</p>
          </div>
        </form>
        <h3 v-if="blocks.length" class="sec__k blocks__k">Coming up</h3>
        <ul v-if="blocks.length" class="blist">
          <li v-for="b in blocks" :key="b.id">
            <span><b>{{ fmtDate(b.date) }}</b> · {{ blockTime(b) }}<template v-if="b.reason"> · {{ b.reason }}</template></span>
            <AdminConfirmButton label="Remove" size="sm" :question="`Remove the block on ${fmtDate(b.date)}? That time becomes bookable again.`" confirm-label="Yes, remove" @confirm="removeBlock(b)" />
          </li>
        </ul>
        <p v-else class="muted sec__p">No blocked time coming up.</p>
      </div>
    </AdminDialog>
  </div>
</template>

<style scoped>
.h { margin: 0; }
.p { margin: var(--tm-sys-space-2) 0 0; max-width: 70ch; }
.tabs { display: flex; flex-wrap: wrap; gap: var(--tm-sys-space-1); margin: var(--tm-sys-space-3) 0 var(--tm-sys-space-4); border-bottom: 1px solid var(--tm-sys-color-outline); }
.tab {
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 14px; margin-bottom: -1px; text-decoration: none;
  font-family: var(--tm-sys-type-data-family); font-size: var(--tm-sys-type-data-size-sm); letter-spacing: .1em; text-transform: uppercase;
  color: var(--tm-sys-color-on-surface-variant); border-bottom: 2px solid transparent;
}
.tab:hover { color: var(--tm-sys-color-on-surface); }
.tab--on { color: var(--tm-sys-color-on-surface); border-bottom-color: var(--tm-sys-color-secondary); }
.tab__n { min-width: 20px; padding: 1px 6px; border-radius: var(--tm-sys-shape-corner-pill); background: var(--tm-sys-color-secondary); color: var(--tm-sys-color-on-secondary); font-size: 10px; text-align: center; }
/* loading: the rows hold their shape and breathe, one after another */
.rows--wait .bkrow { pointer-events: none; }
.bone--xs { width: 72px; height: 8px; }
.bone--lg { width: min(320px, 70%); height: 14px; margin: 4px 0 2px; }
.bone--md { width: min(220px, 50%); }
.bone--sm { width: 64px; height: 14px; }
.bone--chip { width: 76px; height: 22px; border-radius: var(--tm-sys-shape-corner-pill); }
.empty { padding: var(--tm-sys-space-5); border: 1px dashed var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner); }
.rows { list-style: none; margin: 0; padding: 0; border: 1px solid var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner); background: var(--tm-sys-elevation-2-bg); }
.bkrow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: var(--tm-sys-space-2) var(--tm-sys-space-4); padding: var(--tm-sys-space-3) var(--tm-sys-space-4); }
.bkrow + .bkrow { border-top: 1px solid var(--tm-sys-color-outline-variant); }
.bkrow__main { display: grid; gap: 2px; min-width: 0; text-decoration: none; color: var(--tm-sys-color-on-surface); }
.bkrow__main:hover .bkrow__when { color: var(--tm-sys-color-primary-hover); }
.bkrow__ref { font-size: var(--tm-sys-type-data-size-xs); color: var(--tm-sys-color-secondary-hover); letter-spacing: .1em; }
.bkrow__when b { font-weight: 600; }
.bkrow__who { font-size: 14px; color: var(--tm-sys-color-on-surface-variant); }
.bkrow__total { font-family: var(--tm-sys-type-display-family); font-variation-settings: var(--tm-sys-type-price-axes); font-size: 17px; }
.bkrow__age { font-size: var(--tm-sys-type-data-size-xs); color: var(--tm-sys-color-on-surface-faint); }
.chip { font-family: var(--tm-sys-type-data-family); font-size: 10px; letter-spacing: .14em; text-transform: uppercase; padding: 4px 8px; border-radius: var(--tm-sys-shape-corner-pill); border: 1px solid var(--tm-sys-color-outline); color: var(--tm-sys-color-on-surface-faint); }
.chip--approved { color: var(--tm-sys-color-primary-hover); border-color: var(--tm-sys-color-primary-container); background: var(--tm-sys-color-primary-tint); }
.tab__n--late { background: var(--tm-sys-color-error); color: #fff; }
.chip--late { color: var(--tm-sys-color-error); border-color: var(--tm-sys-color-error); }
.find { display: flex; align-items: center; gap: var(--tm-sys-space-3); margin: 0 0 var(--tm-sys-space-4); }
.find input {
  flex: 1 1 auto; max-width: 420px; min-height: 40px; padding: 8px 12px; font-size: 15px;
  background: var(--tm-sys-color-surface); color: var(--tm-sys-color-on-surface); border: 1px solid var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner);
}
.find input:focus { outline: none; border-color: var(--tm-sys-color-primary); }
.find__n { font-size: var(--tm-sys-type-data-size-xs); color: var(--tm-sys-color-on-surface-faint); }
.find__block { margin-left: auto; }
.blocks { display: grid; gap: var(--tm-sys-space-4); }
.blocks__k { margin-top: var(--tm-sys-space-2); }
.chip--warn { color: var(--tm-sys-color-secondary-hover); border-color: var(--tm-sys-color-secondary-container); background: var(--tm-sys-color-secondary-tint); cursor: help; }
.sec { margin-top: var(--tm-sys-space-7); border: 1px solid var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner); background: var(--tm-sys-elevation-2-bg); padding: var(--tm-sys-space-5); display: grid; gap: var(--tm-sys-space-3); }
.sec__k { margin: 0; font-family: var(--tm-sys-type-data-family); font-size: var(--tm-sys-type-data-size-xs); font-weight: 500; letter-spacing: .16em; text-transform: uppercase; color: var(--tm-sys-color-secondary-hover); }
.sec__p { margin: 0; font-size: 14.5px; }
.bpick { display: grid; gap: var(--tm-sys-space-5) var(--tm-sys-space-6); grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); align-items: start; }
.bpick__side { display: grid; gap: var(--tm-sys-space-4); }
.bpick .err { margin: 0; }
.seg { display: inline-flex; justify-self: start; border: 1px solid var(--tm-sys-color-outline); border-radius: var(--tm-sys-shape-corner); overflow: hidden; }
.seg__b {
  padding: 9px 16px; border: 0; background: none; cursor: pointer; color: var(--tm-sys-color-on-surface-variant);
  font-family: var(--tm-sys-type-data-family); font-size: 11.5px; letter-spacing: .1em; text-transform: uppercase;
}
.seg__b + .seg__b { border-left: 1px solid var(--tm-sys-color-outline); }
.seg__b:hover { color: var(--tm-sys-color-on-surface); }
.seg__b[aria-checked="true"] { background: var(--tm-sys-color-secondary); color: var(--tm-sys-color-on-secondary); font-weight: 500; }
.seg__b:focus-visible { outline: 2px solid var(--tm-sys-color-focus); outline-offset: -2px; }
.blist { list-style: none; margin: 0; padding: 0; display: grid; }
.blist li { display: flex; justify-content: space-between; align-items: center; gap: var(--tm-sys-space-3); padding: 10px 0; border-top: 1px solid var(--tm-sys-color-outline-variant); font-size: 14.5px; }
.blist b { font-weight: 600; }
.ic {
  height: 28px; padding: 0 10px; cursor: pointer; font-family: var(--tm-sys-type-data-family); font-size: 11px; letter-spacing: .08em; text-transform: uppercase;
  background: transparent; color: var(--tm-sys-color-on-surface-variant); border: 1px solid var(--tm-sys-color-outline-variant); border-radius: var(--tm-sys-shape-corner);
}
.ic:hover { border-color: var(--tm-sys-color-error); color: var(--tm-sys-color-error); }
</style>
