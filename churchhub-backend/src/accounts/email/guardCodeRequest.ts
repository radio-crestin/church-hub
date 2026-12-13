import { APIError } from 'better-auth'
import type { SyncStore } from '../../sync/state/ChurchState'
import { requestIp } from '../../utils/requestIp'
import { alertEmail } from './alertEmail'
import { bodyEmail } from './bodyEmail'
import type { EmailSettings } from './emailSettings'
import { codeAllowance, ledgerDay, reserveCode } from './emailLedger'
import { forgetCodeTries } from './forgetCodeTries'
import { isKnownAddress } from './isKnownAddress'
import { sendEmail } from './sendEmail'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** What the guard reads of better-auth's request. */
interface CodeRequest {
  body?: unknown
  request?: Request
}

/**
 * Before better-auth makes a code: only for signing in, to an address that
 * looks like one, and only while today's ledger has a slot for it
 * (reserveCode); the new code starts with all its tries. The slot that
 * fills what anyone may take sends the one alert. A refusal answers 429
 * with its reason as the code.
 */
export async function guardCodeRequest(
  ctx: CodeRequest,
  store: SyncStore,
  settings: EmailSettings
): Promise<void> {
  if ((ctx.body as { type?: unknown } | undefined)?.type !== 'sign-in') {
    throw new APIError('BAD_REQUEST', { code: 'sign_in_only', message: 'Codes are for signing in only' })
  }
  const email = bodyEmail(ctx.body)
  if (!EMAIL.test(email)) {
    throw new APIError('BAD_REQUEST', { code: 'invalid_email', message: 'Not an email address' })
  }
  const now = Date.now()
  const ip = requestIp(ctx.request)
  const known = await isKnownAddress(store, email)
  const slot = await reserveCode(store, settings.dailyLimit, { email, ip, known }, now)
  if (slot.refused) {
    throw new APIError('TOO_MANY_REQUESTS', { code: slot.refused, message: 'No code can be sent now' })
  }
  await forgetCodeTries(store, email)
  if (slot.alert && settings.alertTo) {
    const allowance = codeAllowance(settings.dailyLimit)
    await sendEmail(settings, alertEmail(settings.alertTo, settings.dailyLimit, allowance, ledgerDay(now)))
  }
}
