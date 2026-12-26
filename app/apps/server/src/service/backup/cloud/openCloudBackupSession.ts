import { cloudBackupFetch } from './cloudBackupFetch'
import { keepServiceSession, type ServiceSession } from './cloudBackupSession'
import { saveInBackground } from '../../../db/writeTurns'

/**
 * Swaps a sign-in's grant and this server's verifier for a cloud backup
 * session and keeps it (this PC is signed in to cloud backup). The grant
 * comes from a backup sign-in or from the Church Hub Cloud (owner) sign-in.
 * Returns the account's email.
 */
export async function openCloudBackupSession(
  serviceUrl: string,
  grant: string,
  verifier: string,
): Promise<string> {
  const session = await cloudBackupFetch<ServiceSession>(
    serviceUrl,
    'POST',
    '/backup/session',
    { body: { grant, verifier } },
  )
  await saveInBackground(() => keepServiceSession(serviceUrl, session))
  return session.email
}
