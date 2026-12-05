import { newRef } from '../../app/utils/booking'

/* Delivers a brief (or, with no CMS database, a booking request) to the
   studio inbox. Without an API key it answers ok:false, reason:'not-configured'
   and the client keeps its copy-and-WhatsApp fallback. */
interface SendBody {
  kind: 'brief' | 'booking'
  subject?: string
  text: string
  replyTo?: string
  name?: string
  /** Honeypot: real browsers leave this empty. */
  website?: string
}

const MAX_TEXT = 12_000

export default defineEventHandler(async (event) => {
  const body = await readBody<Partial<SendBody>>(event).catch(() => null)
  if (!body || (body.kind !== 'brief' && body.kind !== 'booking') || typeof body.text !== 'string') {
    setResponseStatus(event, 400)
    return { ok: false, reason: 'bad-request' }
  }
  if (body.website) return { ok: true, sent: false, reason: 'ignored' } // bot filled the honeypot
  if (body.text.length > MAX_TEXT) { setResponseStatus(event, 413); return { ok: false, reason: 'too-long' } }

  /* A booking request sent this way (no database, or it failed to save) gets
     its reference here, never in the browser, and the client only learns it
     once the studio has the email: a reference always means we have it. */
  const ref = body.kind === 'booking' ? newRef() : undefined
  const subject = ref
    ? `Booking request ${ref}${body.subject ? ' — ' + body.subject : ''}`
    : body.subject || 'Project brief'
  const text = ref ? body.text.replace(/^(.*\n)/, `$1Reference : ${ref}\n`) : body.text
  const r = await sendMail(event, {
    subject, text, html: formMail(body.kind, subject, text), replyTo: body.replyTo, tag: body.kind,
  })
  console.log(`form mail (${body.kind}) "${subject}": ${r.sent ? 'sent' : r.reason}`)
  if (r.sent) return { ok: true, sent: true, ...(ref ? { ref } : {}) }
  if (r.reason !== 'not-configured') setResponseStatus(event, 502)
  return { ok: false, sent: false, reason: r.reason }
})
