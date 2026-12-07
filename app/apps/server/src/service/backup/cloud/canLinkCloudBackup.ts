import { readCloudBackupCredential } from './cloudBackupCredential'
import { isCloudBackupAvailable } from './isCloudBackupAvailable'
import { getBackendBaseUrl } from '../../backend'

/**
 * Whether a Church Hub Cloud sign-in through `serviceUrl` should also sign
 * this PC in to cloud backup: backup is offered, this PC isn't signed in to
 * it yet, and the sign-in goes to the backend backups live on (a church
 * that joined cloud sync on another backend, such as the legacy Worker,
 * signs in to backups on their own).
 */
export function canLinkCloudBackup(serviceUrl: string): boolean {
  return (
    isCloudBackupAvailable() &&
    readCloudBackupCredential() === null &&
    new URL(serviceUrl).origin === new URL(getBackendBaseUrl()).origin
  )
}
