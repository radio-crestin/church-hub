import { forgetAccount, readAccount } from '../account/accountRecord'
import { deleteAccount } from '../account/deleteAccount'
import { endWebSessions } from '../members/webSessionGeneration'
import { appleSubject } from '../owner/accountSubject'
import type { SyncStore } from '../state/ChurchState'
import type { AppleEvent } from './readAppleNotification'

/** Apple names the deletion `account-delete`; some notifications say `account-deleted`. */
const DELETED = new Set(['account-delete', 'account-deleted'])

/**
 * Acts on what Apple tells: the person stopped using their Apple account
 * with Church Hub (`consent-revoked`): every session it has ends; they
 * deleted it: the account is deleted as from the app (deleteAccount), by
 * the email its last sign-in kept. Other events (a relay address turned
 * off or on) change nothing.
 */
export async function handleAppleEvent(store: SyncStore, event: AppleEvent): Promise<void> {
  const subject = appleSubject(event.sub)
  if (event.type !== 'consent-revoked' && !DELETED.has(event.type)) return
  const account = await readAccount(store, subject)
  if (event.type === 'consent-revoked') {
    await endWebSessions(store, subject)
    if (account) await endWebSessions(store, account.email)
    return
  }
  if (account) await deleteAccount(store, account)
  else {
    await endWebSessions(store, subject)
    await forgetAccount(store, subject)
  }
}
