import { type LiveTarget, liveUrl } from './liveUrl'
import { getInstallation } from '../sync/cloud/getInstallation'

/** Live calls are tiny: one that takes longer is treated as lost. */
const TIMEOUT_MS = 10_000

/** The headers every live call sends: the token, and the PC's installation. */
export function liveHeaders(target: LiveTarget): Record<string, string> {
  const installation = getInstallation()
  return {
    Authorization: `Bearer ${target.token}`,
    ...(installation && {
      'X-Church-Hub-Installation': installation.id,
      'X-Church-Hub-Installation-Name': encodeURIComponent(installation.name),
    }),
  }
}

/** The backend's answer to a live call: its status and JSON body. */
export interface LiveAnswer<T> {
  status: number
  body: T & { code?: string; error?: string }
}

/** One call to the church's live routes (churchhub-backend /live). */
export async function liveRequest<T>(
  target: LiveTarget,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  path = '',
  body?: unknown,
): Promise<LiveAnswer<T>> {
  const response = await fetch(liveUrl(target, path), {
    method,
    headers: {
      ...liveHeaders(target),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const json = (await response
    .json()
    .catch(() => ({}))) as LiveAnswer<T>['body']
  return { status: response.status, body: json }
}
