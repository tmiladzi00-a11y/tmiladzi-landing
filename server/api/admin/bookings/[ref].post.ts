import { approvalQuote, clashes, studioToday } from '../../../../app/utils/booking'
import { fmtDate } from '../../../../app/utils/dates'
import { hoursSummary, isOffered } from '../../../../app/utils/packageHours'

/* Staff decisions on a booking:
     approve  { start, hours, note?, override? }  holds the time; re-prices extra hours
     decline  { note? }                            a pending request
     cancel   { note? }                            an approved booking; frees the time
     reschedule { date, start, note?, override? }  moves an approved booking; same length and price
     deposit-paid / deposit-unpaid                 records the deposit (no email)
   Approving over something that already holds the time needs override: true.
   Moving a booking to a time outside its package's Package hours (a new date
   or start; accepting at the requested time is always fine) needs
   outsideHours: true: staff may, after the admin has warned them.
   The client is emailed either way; the response says whether that worked. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

/* 409 unless staff said yes: the package does not start then (its hours as they are now) */
async function assertOffered(db: ReturnType<typeof requireDb>, packageId: string, date: string, start: string, allowed: unknown) {
  if (allowed === true) return
  const { services, settings } = await loadCatalog(db)
  const pkg = services.find((s) => s.id === packageId)
  if (!pkg || isOffered(pkg.packageHours, date, start)) return
  throw createError({
    statusCode: 409,
    statusMessage: `${fmtDate(date)} at ${start} is outside ${pkg.name} hours (${hoursSummary(pkg.packageHours, settings)}).`,
    data: { outsideHours: true },
  })
}

export default defineEventHandler(async (event) => {
  const db = requireDb(event)
  const ref = getRouterParam(event, 'ref')!
  const body = await readBody<Record<string, unknown>>(event).catch(() => null) ?? {}
  const booking = await getBooking(db, ref)
  if (!booking) throw createError({ statusCode: 404, statusMessage: 'No such booking' })
  const by = event.context.admin!.email
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : ''

  if (body.action === 'deposit-paid' || body.action === 'deposit-unpaid') {
    if (!await setDepositPaid(db, ref, body.action === 'deposit-paid', by)) {
      throw createError({ statusCode: 409, statusMessage: 'Only an accepted booking has a deposit to record' })
    }
    return { booking: (await getBooking(db, ref))!, mailed: false }
  }

  if (body.action === 'approve') {
    if (booking.status !== 'pending') throw createError({ statusCode: 409, statusMessage: `This booking is already ${booking.status}` })
    const start = typeof body.start === 'string' && TIME.test(body.start) ? body.start : null
    const hours = Number(body.hours)
    const errors: Record<string, string> = {}
    if (!start) errors.start = 'A start time, e.g. 09:00'
    if (!Number.isInteger(hours) || hours < 1 || hours > 24) errors.hours = 'Whole hours, 1 to 24'
    if (Object.keys(errors).length) throw createError({ statusCode: 422, statusMessage: 'Check the highlighted fields', data: errors })
    if (start !== booking.start) await assertOffered(db, booking.packageId, booking.date, start!, body.outsideHours)
    const busy = (await readBusy(db, studioToday(Date.now() - 86_400_000))).filter((x) => x.key !== ref)
    const hit = clashes(busy, booking.date, start!, hours).map((x) => x.label)
    if (hit.length && body.override !== true) {
      throw createError({ statusCode: 409, statusMessage: 'This overlaps time that is already taken', data: { clashes: hit } })
    }
    const priced = approvalQuote(booking.package, booking.addons, hours)
    const ok = await decideBooking(db, ref, {
      status: 'approved', by, note, start: start!, approvedHours: hours,
      addons: priced.addons, total: priced.quote.total, deposit: priced.quote.deposit, tbq: priced.quote.tbc,
    })
    if (!ok) throw createError({ statusCode: 409, statusMessage: 'Someone else has just decided this booking' })
  } else if (body.action === 'reschedule') {
    if (booking.status !== 'approved') throw createError({ statusCode: 409, statusMessage: 'Only an accepted booking can be moved' })
    const date = typeof body.date === 'string' && DATE.test(body.date) && !Number.isNaN(Date.parse(body.date)) ? body.date : null
    const start = typeof body.start === 'string' && TIME.test(body.start) ? body.start : null
    const errors: Record<string, string> = {}
    if (!date) errors.date = 'Choose a date'
    else if (date < studioToday()) errors.date = 'That date has passed'
    if (!start) errors.start = 'A start time, e.g. 09:00'
    if (!errors.date && !errors.start && date === booking.date && start === booking.start) errors.date = 'That is when it already is'
    if (Object.keys(errors).length) throw createError({ statusCode: 422, statusMessage: 'Check the highlighted fields', data: errors })
    const hours = booking.approvedHours ?? booking.requestedHours
    await assertOffered(db, booking.packageId, date!, start!, body.outsideHours)
    const busy = (await readBusy(db, studioToday(Date.now() - 86_400_000))).filter((x) => x.key !== ref)
    const hit = clashes(busy, date!, start!, hours).map((x) => x.label)
    if (hit.length && body.override !== true) {
      throw createError({ statusCode: 409, statusMessage: 'This overlaps time that is already taken', data: { clashes: hit } })
    }
    const from = { date: booking.date, start: booking.start }
    if (!await rescheduleBooking(db, ref, { date: date!, start: start!, by, from: `${from.date} ${from.start}` })) {
      throw createError({ statusCode: 409, statusMessage: 'This booking has just changed. Reload and try again.' })
    }
    const moved = (await getBooking(db, ref))!
    const mail = clientRescheduledMail(moved, from, note)
    const sent = await sendMail(event, { ...mail, to: moved.email, replyTo: studioAddress(event), tag: 'booking-rescheduled' })
    console.log(`booking ${ref} moved from ${from.date} ${from.start} to ${date} ${start} by ${by}; client mail: ${sent.sent ? 'sent' : sent.reason}`)
    return { booking: moved, mailed: sent.sent }
  } else if (body.action === 'decline' || body.action === 'cancel') {
    const status = body.action === 'decline' ? 'declined' : 'cancelled'
    const ok = await decideBooking(db, ref, { status, by, note })
    if (!ok) throw createError({ statusCode: 409, statusMessage: `Only a ${status === 'declined' ? 'pending' : 'approved'} booking can be ${status}` })
  } else {
    throw createError({ statusCode: 400, statusMessage: 'Unknown action' })
  }

  const updated = (await getBooking(db, ref))!
  const mail = updated.status === 'approved' ? clientApprovedMail(updated) : clientClosedMail(updated)
  const sent = await sendMail(event, { ...mail, to: updated.email, replyTo: studioAddress(event), tag: `booking-${updated.status}` })
  console.log(`booking ${ref} ${updated.status} by ${by}; client mail: ${sent.sent ? 'sent' : sent.reason}`)
  return { booking: updated, mailed: sent.sent }
})
