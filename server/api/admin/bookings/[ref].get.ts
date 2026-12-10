import { clashes, studioToday } from '../../../../app/utils/booking'
import { hourlySlots } from '../../../../app/utils/catalog'
import { hoursSummary, isOffered } from '../../../../app/utils/packageHours'

/* One booking, with whatever already holds time at its slot (itself excluded).
   For moving it: everything else that holds time from today, and the studio's
   start times, so the admin can show which days and hours are free. */
export default defineEventHandler(async (event) => {
  const db = requireDb(event)
  const booking = await getBooking(db, getRouterParam(event, 'ref')!)
  if (!booking) throw createError({ statusCode: 404, statusMessage: 'No such booking' })
  const busy = (await readBusy(db, studioToday(Date.now() - 86_400_000))).filter((x) => x.key !== booking.ref)
  const hours = booking.approvedHours ?? booking.requestedHours
  const { settings, services } = await loadCatalog(db)
  /* the package's hours as they are now, for the pickers and the "outside hours" note */
  const packageHours = services.find((s) => s.id === booking.packageId)?.packageHours ?? null
  const slots = [...new Set([...hourlySlots(settings.dayStart, settings.dayEnd), booking.start])].sort()
  return {
    booking,
    clashes: clashes(busy, booking.date, booking.start, hours).map((x) => x.label),
    busy: busy.map(({ s, e, kind, label }) => ({ s, e, kind, label })),
    slots,
    packageHours,
    hoursText: hoursSummary(packageHours, settings),
    outsideHours: ['pending', 'approved'].includes(booking.status) && !isOffered(packageHours, booking.date, booking.start),
  }
})
