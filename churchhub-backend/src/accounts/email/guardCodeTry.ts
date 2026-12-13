import { APIError } from 'better-auth'
import type { SyncStore } from '../../sync/state/ChurchState'
import { bodyEmail } from './bodyEmail'
import { reserveCodeTry } from './reserveCodeTry'

/** Before better-auth checks a code: one of its tries taken first (reserveCodeTry). */
export async function guardCodeTry(ctx: { body?: unknown }, store: SyncStore): Promise<void> {
  const email = bodyEmail(ctx.body)
  if (!email) throw new APIError('BAD_REQUEST', { code: 'invalid_email', message: 'Not an email address' })
  await reserveCodeTry(store, email, Date.now())
}
