import { APIError } from 'better-auth'
import type { SyncStore } from '../../sync/state/ChurchState'
import { alertEmail } from './alertEmail'
import type { EmailSettings } from './emailSettings'
import { ledgerDay, reserveCode } from './emailLedger'
import { sendEmail } from './sendEmail'

/** better-auth's route that makes and sends a code. */
export const SEND_CODE_PATH = '/email-otp/send-verification-otp'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** What the guard reads of better-auth's request. */
interface CodeRequest {
  body?: unknown
  request?: Request
}

/**
 * Before better-auth makes a code: only for signing in, to an address that
 * looks like one, and only while today's ledger has a slot for it
 * (reserveCode). The slot that is the day's last code sends the one alert.
 * A refusal answers 429 with its reason as the code.
 */
export async function guardCodeRequest(
  ctx: CodeRequest,
  store: SyncStore,
  settings: EmailSettings
): Promise<void> {
  const body = (ctx.body ?? {}) as { email?: unknown; type?: unknown }
  if (body.type !== 'sign-in') {
    throw new APIError('BAD_REQUEST', { code: 'sign_in_only', message: 'Codes are for signing in only' })
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!EMAIL.test(email)) {
    throw new APIError('BAD_REQUEST', { code: 'invalid_email', message: 'Not an email address' })
  }
  const now = Date.now()
  const ip = ctx.request?.headers.get('cf-connecting-ip') ?? 'unknown'
  const slot = await reserveCode(store, settings.dailyLimit, { email, ip }, now)
  if (slot.refused) {
    throw new APIError('TOO_MANY_REQUESTS', { code: slot.refused, message: 'No code can be sent now' })
  }
  if (slot.alert && settings.alertTo) {
    await sendEmail(settings, alertEmail(settings.alertTo, settings.dailyLimit, ledgerDay(now)))
  }
}
