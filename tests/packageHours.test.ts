import { describe, it, expect } from 'vitest'
import { SERVICES, BOOKING_DEFAULTS } from '~/content/services'
import type { Catalog, PackageHours } from '~/content/types'
import { checkBookingRequest } from '~/utils/booking'
import { checkPackage, blankPackage, hourlySlots } from '~/utils/catalog'
import { weekdayOf, offeredSlots, isOffered, hoursSummary, checkPackageHours, parsePackageHours } from '~/utils/packageHours'

const SLOTS = hourlySlots('07:00', '18:00')
const closed = (): PackageHours => [null, null, null, null, null, null, null]
/* Saturday mornings only */
const SAT: PackageHours = closed().map((_, i) => (i === 5 ? { from: '08:00', until: '12:00' } : null))
const SAT_DATE = '2026-11-14' // a Saturday
const TUE_DATE = '2026-11-10'

describe('weekdayOf', () => {
  it('counts Monday as 0 and Sunday as 6', () => {
    expect(weekdayOf('2026-12-07')).toBe(0) // Monday
    expect(weekdayOf(SAT_DATE)).toBe(5)
    expect(weekdayOf('2026-12-13')).toBe(6) // Sunday
  })
})

describe('offeredSlots', () => {
  it('offers every studio start time when the package has no hours', () => {
    expect(offeredSlots(null, TUE_DATE, SLOTS)).toEqual(SLOTS)
  })
  it('offers start times from the window start up to the hour before it ends', () => {
    expect(offeredSlots(SAT, SAT_DATE, SLOTS)).toEqual(['08:00', '09:00', '10:00', '11:00'])
  })
  it('offers nothing on a closed day', () => {
    expect(offeredSlots(SAT, TUE_DATE, SLOTS)).toEqual([])
  })
  it('never reaches outside the studio hours', () => {
    const early = closed().map(() => ({ from: '05:00', until: '09:00' }))
    expect(offeredSlots(early, TUE_DATE, SLOTS)).toEqual(['07:00', '08:00'])
  })
  it('isOffered agrees', () => {
    expect(isOffered(SAT, SAT_DATE, '11:00')).toBe(true)
    expect(isOffered(SAT, SAT_DATE, '12:00')).toBe(false)
    expect(isOffered(undefined, TUE_DATE, '15:00')).toBe(true)
  })
})

describe('hoursSummary', () => {
  it('is empty for a package with no hours', () => {
    expect(hoursSummary(null)).toBe('')
  })
  it('names a single day', () => {
    expect(hoursSummary(SAT)).toBe('Saturdays, 08:00–12:00')
  })
  it('groups runs of days with the same window', () => {
    const h = closed().map((_, i) => (i < 5 ? { from: '16:00', until: '18:00' } : i === 5 ? { from: '08:00', until: '12:00' } : null))
    expect(hoursSummary(h)).toBe('Weekdays 16:00–18:00 · Saturdays 08:00–12:00')
    expect(hoursSummary(closed().map(() => ({ from: '09:00', until: '17:00' })))).toBe('Every day, 09:00–17:00')
    expect(hoursSummary(closed().map((_, i) => (i >= 1 && i <= 3 ? { from: '09:00', until: '17:00' } : null)))).toBe('Tue–Thu, 09:00–17:00')
  })
  it('shows the window cut to the studio hours', () => {
    const h = closed().map((_, i) => (i === 5 ? { from: '06:00', until: '20:00' } : null))
    expect(hoursSummary(h, { dayStart: '07:00', dayEnd: '18:00' })).toBe('Saturdays, 07:00–18:00')
  })
})

describe('checkPackageHours', () => {
  it('accepts null as "any time"', () => {
    const e = {}
    expect(checkPackageHours(null, true, e)).toBeNull()
    expect(e).toEqual({})
  })
  it('needs seven days', () => {
    const e: Record<string, string> = {}
    checkPackageHours([null], false, e)
    expect(e.packageHours).toBeTruthy()
  })
  it('flags a window that ends before it starts, on that day', () => {
    const e: Record<string, string> = {}
    checkPackageHours(closed().map((_, i) => (i === 2 ? { from: '12:00', until: '09:00' } : null)), false, e)
    expect(e['packageHours.2']).toMatch(/after the start/)
  })
  it('refuses to publish a package closed every day, but a draft may be', () => {
    const e: Record<string, string> = {}
    checkPackageHours(closed(), true, e)
    expect(e.packageHours).toMatch(/drafts/)
    const d: Record<string, string> = {}
    checkPackageHours(closed(), false, d)
    expect(d).toEqual({})
  })
  it('is part of the package check', () => {
    const r = checkPackage({ ...blankPackage(), id: 'x', name: 'X', cov: '1 hour', packageHours: SAT, published: true })
    expect(r.ok && r.value.packageHours).toEqual(SAT)
  })
  it('reads stored hours, and treats anything unreadable as "any time"', () => {
    expect(parsePackageHours(JSON.stringify(SAT))).toEqual(SAT)
    expect(parsePackageHours('not json')).toBeNull()
    expect(parsePackageHours(null)).toBeNull()
  })
})

describe('a booking request outside Package hours', () => {
  const catalog: Catalog = {
    source: 'cms', settings: BOOKING_DEFAULTS,
    services: SERVICES.map((s) => (s.id === 'sessions' ? { ...s, packageHours: SAT } : s)),
  }
  const NOW = Date.UTC(2026, 9, 24, 4)
  const request = (over: Record<string, unknown>) => ({
    serviceId: 'sessions', addons: {}, name: 'Mutale Banda', email: 'mutale@example.com', phone: '+260 96 000 0000',
    termsAccepted: true, termsVersion: 'v1', privacyVersion: 'v1', ...over,
  })
  it('is refused on a closed day, saying when the package is offered', () => {
    const r = checkBookingRequest(request({ date: TUE_DATE, start: '09:00' }), catalog, [], NOW)
    expect(!r.ok && r.errors.start).toBe('Photoshoot Sessions hours are Saturdays, 08:00–12:00. Choose another date or time.')
  })
  it('is refused outside the window on an open day', () => {
    const r = checkBookingRequest(request({ date: SAT_DATE, start: '12:00' }), catalog, [], NOW)
    expect(r.ok).toBe(false)
  })
  it('goes through inside the window, and for packages without hours', () => {
    expect(checkBookingRequest(request({ date: SAT_DATE, start: '11:00' }), catalog, [], NOW).ok).toBe(true)
    expect(checkBookingRequest(request({ serviceId: 'events', date: TUE_DATE, start: '09:00' }), catalog, [], NOW).ok).toBe(true)
  })
})
