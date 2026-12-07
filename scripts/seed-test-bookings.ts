/* Test bookings for the LOCAL admin database, to try accepting, rescheduling
   and cancelling without a real client.
     bun scripts/seed-test-bookings.ts
   Safe to re-run: it removes its own bookings (references TM-TEST…) and adds
   them again, dated from today. It never touches the production database.

   Every booking's email is delivered@resend.dev, Resend's test inbox: what the
   admin sends to it shows in the Resend dashboard (Emails) and reaches nobody. */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SERVICES } from '../app/content/services'
import type { Service } from '../app/content/types'
import { TERMS_VERSION, PRIVACY_VERSION } from '../app/content/terms'

const EMAIL = 'delivered@resend.dev'
const pkg = (id: string): Service => SERVICES.find((s) => s.id === id)!
/* the package price, plus its "Additional time" add-on for hours past the package's own */
function price(p: Service, hours: number) {
  const extra = Math.max(0, hours - p.hours)
  const time = p.addons.find((a) => a.id === 'time')
  const total = (p.price ?? 0) + (extra && time?.price ? extra * time.price : 0)
  return { addons: extra && time ? { time: extra } : {}, total, deposit: Math.round(total * p.dep), depositPct: Math.round(p.dep * 100) }
}

/* dates as days from today, so the seed stays current */
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const stamp = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')

interface Seed {
  ref: string; status: 'pending' | 'approved' | 'declined' | 'cancelled'; pkg: string
  date: number; start: string; hours: number; name: string; partner?: string; phone: string
  venue: string; notes: string; decided?: number; paid?: boolean; note?: string
}

const SEEDS: Seed[] = [
  // confirmed, deposit due: the plain reschedule
  { ref: 'TM-TESTA2', status: 'approved', pkg: 'wedding', date: 12, start: '09:00', hours: 10, name: 'Chanda Mwila', partner: 'Joseph Mwila', phone: '0977 100 201', venue: 'Protea Hotel, Kitwe', notes: 'Family group photos after the ceremony.', decided: -1 },
  // confirmed the day after A: rescheduling A onto it shows the clash warning
  { ref: 'TM-TESTB3', status: 'approved', pkg: 'events', date: 13, start: '10:00', hours: 4, name: 'Natasha Phiri', phone: '0966 300 402', venue: 'Nkana Golf Club', notes: 'Company year-end lunch.', decided: -2 },
  // confirmed, deposit already paid: the email says it moves with the booking
  { ref: 'TM-TESTC4', status: 'approved', pkg: 'sessions', date: 17, start: '14:00', hours: 2, name: 'Mutinta Hamoonga', phone: '0955 500 603', venue: 'Studio, Riverside', notes: 'Graduation portraits.', decided: -5, paid: true },
  // confirmed, deposit overdue (accepted more than 72 hours ago)
  { ref: 'TM-TESTD5', status: 'approved', pkg: 'wedding', date: 33, start: '11:00', hours: 11, name: 'Bwalya Kunda', partner: 'Grace Kunda', phone: '0977 700 804', venue: 'Mindolo Dam, Kitwe', notes: 'Outdoor ceremony; rain plan is the church hall.', decided: -6 },
  // waiting for a decision
  { ref: 'TM-TESTE6', status: 'pending', pkg: 'events', date: 21, start: '15:00', hours: 4, name: 'Kelvin Sakala', phone: '0966 900 905', venue: 'Home, Parklands', notes: "Mum's 60th birthday.", decided: undefined },
  { ref: 'TM-TESTF7', status: 'pending', pkg: 'wedding', date: 40, start: '08:00', hours: 10, name: 'Ruth Tembo', partner: 'Daniel Banda', phone: '0955 200 106', venue: 'Edinburgh Hotel, Kitwe', notes: 'Getting ready shots at two houses.', decided: undefined },
  // closed, for the Declined & cancelled tab
  { ref: 'TM-TESTG8', status: 'cancelled', pkg: 'sessions', date: 9, start: '10:00', hours: 1, name: 'Peter Lungu', phone: '0977 400 307', venue: 'Studio, Riverside', notes: '', decided: -3, note: 'Moved abroad for work.' },
]

const q = (v: unknown) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const sql = [`DELETE FROM bookings WHERE ref LIKE 'TM-TEST%';`]
for (const s of SEEDS) {
  const p = pkg(s.pkg)
  const priced = price(p, s.hours)
  const decided = s.decided == null ? null : stamp(s.decided)
  sql.push(`INSERT INTO bookings (ref, status, package_id, package_name, package_snapshot, date, start, requested_hours, approved_hours,
    addons, total, deposit, deposit_pct, tbq, delivery_text, name, partner, email, phone, venue, region, guests, heard, notes,
    terms_version, privacy_version, terms_fingerprint, marketing_consent, accepted_at, created_at, decided_at, decided_by, decision_note,
    deposit_paid_at, deposit_paid_by) VALUES (${[
    s.ref, s.status, p.id, p.name, JSON.stringify(p), day(s.date), s.start, s.hours, s.status === 'pending' ? null : s.hours,
    JSON.stringify(priced.addons), priced.total, priced.deposit, priced.depositPct, 0,
    `${p.delivery} ${p.deliveryUnit}`, s.name, s.partner ?? '', EMAIL, s.phone, s.venue, 'Within the Copperbelt', '', 'Test booking', s.notes,
    TERMS_VERSION, PRIVACY_VERSION, '', 0, stamp((s.decided ?? 0) - 1), stamp((s.decided ?? 0) - 1), decided,
    decided ? 'seed@localhost' : null, s.note ?? '', s.paid ? stamp((s.decided ?? 0) + 1) : null, s.paid ? 'seed@localhost' : null,
  ].map(q).join(', ')});`)
}

const file = join(mkdtempSync(join(tmpdir(), 'tm-seed-')), 'test-bookings.sql')
writeFileSync(file, sql.join('\n') + '\n')
// --local only: this script must never write to the production database
execFileSync('bunx', ['wrangler', 'd1', 'execute', 'tmiladzi-cms', '--local', '--config', 'wrangler.dev.jsonc', '--file', file], { stdio: 'inherit' })
console.log(`\nSeeded ${SEEDS.length} test bookings (TM-TEST…) in the local database, all to ${EMAIL}.`)
