import { fetcher } from '~/utils/fetcher'
import { SERVICE_UNREACHABLE } from '../utils/isServiceUnreachable'

/** Which backend a sign-in needs: the sync service, or the Google sign-ins. */
export type BackendPart = 'sync' | 'auth'

/**
 * Asked before a sign-in opens its page on the backend: throws
 * `service_unreachable` when the backend doesn't answer, so the app says so
 * next to the button instead of opening a page that never loads.
 */
export async function ensureBackendAnswers(part: BackendPart): Promise<void> {
  const res = await fetcher<{ data?: { answers: boolean } }>(
    `/api/backend/check?part=${part}`,
  )
  if (res.data?.answers === false) throw new Error(SERVICE_UNREACHABLE)
}
