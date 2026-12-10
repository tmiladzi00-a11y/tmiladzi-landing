import type { HourWindow, PackageHours } from '~/content/types'
import type { Errors } from '~/utils/catalog'

/* Package hours (GLOSSARY.md): the times in the week a package may START.
   They limit start times only, never how long a session runs, and they sit
   inside the studio hours: a window wider than the studio's day is cut to it.
   Absent or null hours mean the package starts whenever the studio is open. */

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

const FROM = /^([01]\d|2[0-3]):00$/
const UNTIL = /^(0[1-9]|1\d|2[0-4]):00$/

/** Monday-first weekday, 0–6, of a studio date 'YYYY-MM-DD'. */
export function weekdayOf(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number)
  return (new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() + 6) % 7
}

/** The start times a package offers on a date, out of the studio's own start times. */
export function offeredSlots(hours: PackageHours | null | undefined, dateIso: string, slots: readonly string[]): string[] {
  if (!hours) return [...slots]
  const w = hours[weekdayOf(dateIso)]
  return w ? slots.filter((t) => t >= w.from && t < w.until) : []
}

export function isOffered(hours: PackageHours | null | undefined, dateIso: string, start: string): boolean {
  return offeredSlots(hours, dateIso, [start]).length > 0
}

/** A window cut to the studio hours; null when nothing of it is left. */
export function clipWindow(w: HourWindow, studio: { dayStart: string; dayEnd: string }): HourWindow | null {
  const from = w.from > studio.dayStart ? w.from : studio.dayStart
  const until = w.until < studio.dayEnd ? w.until : studio.dayEnd
  return until > from ? { from, until } : null
}

/** For clients and staff: "Saturdays, 08:00–12:00", or "Weekdays 16:00–18:00 · Saturdays 08:00–12:00".
    Empty when the package has no Package hours. Cut to the studio hours when they are given. */
export function hoursSummary(hours: PackageHours | null | undefined, studio?: { dayStart: string; dayEnd: string }): string {
  if (!hours) return ''
  const days = hours.map((w) => (w && studio ? clipWindow(w, studio) : w))
  const groups: { a: number; b: number; w: HourWindow }[] = []
  days.forEach((w, i) => {
    if (!w) return
    const last = groups.at(-1)
    if (last && last.b === i - 1 && last.w.from === w.from && last.w.until === w.until) last.b = i
    else groups.push({ a: i, b: i, w })
  })
  if (!groups.length) return 'Not offered on any day'
  const label = (a: number, b: number) =>
    a === 0 && b === 6 ? 'Every day'
      : a === 0 && b === 4 ? 'Weekdays'
        : a === 5 && b === 6 ? 'Weekends'
          : a === b ? `${WEEKDAYS[a]}s`
            : `${WEEKDAYS_SHORT[a]}–${WEEKDAYS_SHORT[b]}`
  const parts = groups.map((g) => [label(g.a, g.b), `${g.w.from}–${g.w.until}`])
  return parts.length === 1 ? `${parts[0]![0]}, ${parts[0]![1]}` : parts.map((p) => p.join(' ')).join(' · ')
}

/** Checks Package hours from the editor or the API. Errors go under packageHours and packageHours.<day>. */
export function checkPackageHours(input: unknown, published: boolean, e: Errors): PackageHours | null {
  if (input == null) return null
  if (!Array.isArray(input) || input.length !== 7) { e.packageHours = 'One entry per weekday, Monday to Sunday'; return null }
  const out: PackageHours = input.map((raw, i) => {
    if (raw == null) return null
    const w = raw as Record<string, unknown>
    const from = typeof w.from === 'string' ? w.from : ''
    const until = typeof w.until === 'string' ? w.until : ''
    if (!FROM.test(from) || !UNTIL.test(until)) { e[`packageHours.${i}`] = 'Whole hours, e.g. 08:00 to 12:00'; return null }
    if (until <= from) { e[`packageHours.${i}`] = 'The end must be after the start'; return null }
    return { from, until }
  })
  if (published && !e.packageHours && !Object.keys(e).some((k) => k.startsWith('packageHours.')) && out.every((w) => !w)) {
    e.packageHours = 'Every day is closed, so clients could never book it. Open at least one day, or move the package to drafts.'
  }
  return out
}

/** Package hours as stored: anything unreadable counts as "any time the studio is open". */
export function parsePackageHours(json: string | null | undefined): PackageHours | null {
  if (!json) return null
  try {
    const v = JSON.parse(json)
    const e: Errors = {}
    const hours = checkPackageHours(v, false, e)
    return Object.keys(e).length ? null : hours
  } catch { return null }
}
