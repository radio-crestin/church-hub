import { APIError } from 'better-auth'
import type { SyncStore } from '../../sync/state/ChurchState'
import { requestIp } from '../../utils/requestIp'
import { alertEmail } from './alertEmail'
import { bodyEmail } from './bodyEmail'
import type { EmailSettings } from './emailSettings'
import { codeAllowance, ledgerDay, reserveCode } from './emailLedger'
import { isKnownAddress } from './isKnownAddress'
import { sendEmail } from './sendEmail'

/** What the guard reads of better-auth's request. */
interface CodeRequest {
  body?: unknown
  request?: Request
}

/** better-auth's own answer to a code sent, which the guard gives when it sends none. */
const codeSent = () => ({ success: true })

/**
 * Before better-auth makes a code: only for signing in, to an address
 * better-auth takes as it is, and only while today's ledger has a slot for
 * it (reserveCode). Past the day's allowance the answer is a code sent,
 * though none is (codeSent), and the address is counted as if it got one:
 * an address a church knows and one it doesn't get the same answers, so
 * they tell nobody which is which. The slot that
 * fills what anyone may take sends the one alert. Any other refusal
 * answers 429 with its reason as the code.
 */
export async function guardCodeRequest(
  ctx: CodeRequest,
  store: SyncStore,
  settings: EmailSettings
): Promise<ReturnType<typeof codeSent> | undefined> {
  if ((ctx.body as { type?: unknown } | undefined)?.type !== 'sign-in') {
    throw new APIError('BAD_REQUEST', { code: 'sign_in_only', message: 'Codes are for signing in only' })
  }
  const email = bodyEmail(ctx.body)
  if (!email) throw new APIError('BAD_REQUEST', { code: 'invalid_email', message: 'Not an email address' })
  const now = Date.now()
  const ip = requestIp(ctx.request)
  const known = await isKnownAddress(store, email)
  const slot = await reserveCode(store, settings.dailyLimit, { email, ip, known }, now)
  if (slot.refused) {
    throw new APIError('TOO_MANY_REQUESTS', { code: slot.refused, message: 'No code can be sent now' })
  }
  if (!slot.send) return codeSent()
  if (slot.alert && settings.alertTo) {
    const allowance = codeAllowance(settings.dailyLimit)
    await sendEmail(settings, alertEmail(settings.alertTo, settings.dailyLimit, allowance, ledgerDay(now)))
  }
}
