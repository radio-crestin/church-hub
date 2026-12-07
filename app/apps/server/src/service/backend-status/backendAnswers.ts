import { getBackendBaseUrl } from '../backend'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getSyncServiceUrl } from '../sync/cloud/getSyncServiceUrl'

/** A backend that is up answers its health check at once. */
const CHECK_TIMEOUT_MS = 3000

/** Which backend an action needs: the sync service, or the Google sign-ins. */
export type BackendPart = 'sync' | 'auth'

/**
 * Whether the backend an action needs answers right now, asked before a
 * sign-in opens a browser page on it: when it doesn't, the app says so next
 * to the button instead of opening a page that never loads.
 */
export async function backendAnswers(part: BackendPart): Promise<boolean> {
  const base =
    part === 'sync'
      ? ((await getCloudIdentity())?.serviceUrl ?? getSyncServiceUrl())
      : getBackendBaseUrl()
  try {
    const response = await fetch(`${base.replace(/\/+$/, '')}/health`, {
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    })
    await response.body?.cancel()
    return response.status < 500
  } catch {
    return false
  }
}
