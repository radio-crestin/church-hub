import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { memberTicket } from './webSession'

/**
 * A call to the backend's member routes (`/sync/member…`) with the kept
 * sign-in's ticket; throws the error code the backend answered with.
 */
export async function memberRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${CURRENT_BACKEND_URL}/sync/member${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await memberTicket()}`,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(answer.code ?? `status_${response.status}`)
  return answer as T
}
