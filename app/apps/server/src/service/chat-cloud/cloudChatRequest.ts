import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getInstallation } from '../sync/cloud/getInstallation'

export interface CloudChatResponse<T> {
  status: number
  body: T & { code?: string; error?: string }
}

/**
 * Calls the church's cloud chat log (churchhub-backend's /chat routes) as
 * this PC, with its server token. `signal` ends a long poll early.
 */
export async function cloudChatRequest<T>(
  identity: CloudIdentity,
  method: 'GET' | 'POST' | 'DELETE',
  query: string,
  { body, signal }: { body?: unknown; signal?: AbortSignal } = {},
): Promise<CloudChatResponse<T>> {
  const base = identity.serviceUrl.replace(/\/+$/, '')
  const url = `${base}/chat/churches/${encodeURIComponent(identity.churchId)}/messages${query}`
  const installation = getInstallation()
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${identity.serverToken}`,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(installation && {
        'X-Church-Hub-Installation': installation.id,
        'X-Church-Hub-Installation-Name': encodeURIComponent(installation.name),
      }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })
  const json = (await response
    .json()
    .catch(() => ({}))) as CloudChatResponse<T>['body']
  return { status: response.status, body: json }
}
