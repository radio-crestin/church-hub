import { fetchJsonWithStatus } from '~/utils/fetcher'
import { MixingRequestError } from './MixingRequestError'

/** Set by the server on a Mixing write's response: the change groups it logged (apps/server/src/utils/changeGroupsHeader.ts). */
const CHANGE_GROUPS_HEADER = 'X-Church-Hub-Change-Groups'

export interface Answer<T> {
  data: T
  /** The change groups the request logged. */
  changeGroups: string[]
}

/**
 * Calls an API path (GET, or POST when there is a body) and returns its
 * `data`, with the changes it logged; throws MixingRequestError on any
 * refusal. `timeoutMs`: for a call that waits on purpose (a phone mic check),
 * longer than the usual 15 s.
 */
export async function requestAnswer<T>(
  path: string,
  body?: unknown,
  method: 'PUT' | 'DELETE' | null = null,
  timeoutMs?: number,
): Promise<Answer<T>> {
  const {
    status,
    headers,
    body: answer,
  } = await fetchJsonWithStatus<{
    data?: T
    error?: string
    code?: string
    source?: string
  }>(path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers:
      body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    timeout: timeoutMs,
  })
  const changeGroups =
    headers.get(CHANGE_GROUPS_HEADER)?.split(',').filter(Boolean) ?? []
  if (status >= 400) {
    throw new MixingRequestError(
      status,
      answer.error ?? `HTTP ${status}`,
      answer.data,
      { code: answer.code, source: answer.source, changeGroups },
    )
  }
  return { data: answer.data as T, changeGroups }
}

/** requestAnswer's `data` alone. */
export const requestData = async <T>(
  ...request: Parameters<typeof requestAnswer>
): Promise<T> => (await requestAnswer<T>(...request)).data
