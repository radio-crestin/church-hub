import { disconnectCloud, signOutOfChurchHubCloud } from '~/features/sync'

/**
 * Back to this computer only: signs out of Church Hub Cloud (cloud backups,
 * the owner, and sync of the church that account owns), then stops syncing
 * a guest church too, which no sign-in opened and so outlives a sign-out.
 * An owned church and its backups stay in the cloud, to sign in again.
 */
export async function keepDataOnThisComputer(isGuest: boolean): Promise<void> {
  await signOutOfChurchHubCloud()
  if (isGuest) await disconnectCloud()
}
