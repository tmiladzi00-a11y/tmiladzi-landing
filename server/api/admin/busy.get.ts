import { studioToday } from '../../../app/utils/booking'
import { hourlySlots } from '../../../app/utils/catalog'

/* Everything holding time from today (confirmed bookings and blocks), and the
   studio's hours: what the Block time calendar needs to show what is free. */
export default defineEventHandler(async (event) => {
  const db = requireDb(event)
  const busy = await readBusy(db, studioToday(Date.now() - 86_400_000))
  const { settings } = await loadCatalog(db)
  return {
    busy: busy.map(({ s, e, kind, label }) => ({ s, e, kind, label })),
    hours: hourlySlots(settings.dayStart, settings.dayEnd),
  }
})
