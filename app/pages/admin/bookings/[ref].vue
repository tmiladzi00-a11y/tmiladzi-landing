<script setup lang="ts">
/* A booking on its own page: where the studio's "Accept or decline" email
   links, and the target for links from the calendar and the other lists.
   The Waiting list opens the same view in a dialog instead. */
definePageMeta({ layout: 'admin' })

const bookingRef = String(useRoute().params.ref)
useHead({ title: bookingRef })

/* after a decision: back to the calendar, with the outcome as the message */
const flash = useState('admin-flash', () => '')
function done(message: string) {
  flash.value = message
  return navigateTo({ path: '/admin/bookings', query: { view: 'calendar' } })
}
</script>

<template>
  <div>
    <NuxtLink to="/admin/bookings" class="mono back">← All bookings</NuxtLink>
    <AdminBookingDetail :booking-ref="bookingRef" @done="done" />
  </div>
</template>

<style scoped>
.back { font-size: var(--tm-sys-type-data-size-sm); color: var(--tm-sys-color-on-surface-faint); text-decoration: none; }
.back:hover { color: var(--tm-sys-color-primary-hover); }
</style>
