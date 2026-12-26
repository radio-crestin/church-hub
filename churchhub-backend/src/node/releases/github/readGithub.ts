import { fetchWithin } from '../fetchWithin'
import { readWithin } from '../readWithin'

const TIMEOUT_MS = 60_000
/** The list of 100 releases is about 2 MB. */
const MAX_BYTES = 16 * 1024 * 1024
/** When GitHub doesn't say when its limit resets. */
const DEFAULT_WAIT_MS = 60 * 60 * 1000

/** GitHub answers no more for now (60 requests an hour for each address). */
export class GithubLimitError extends Error {
  constructor(readonly retryAt: number) {
    super(`GitHub's request limit is reached until ${new Date(retryAt).toISOString()}`)
  }
}

/** One answer of GitHub's API. Throws GithubLimitError while it refuses to answer. */
export async function readGithub<T>(url: string): Promise<T> {
  const response = await fetchWithin(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'church-hub-backend' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.ok) return JSON.parse(new TextDecoder().decode(await readWithin(response, MAX_BYTES))) as T
  await response.body?.cancel()
  if (response.status === 403 || response.status === 429) {
    const resetsAt = Number(response.headers.get('x-ratelimit-reset')) * 1000
    const waitMs = Number(response.headers.get('retry-after')) * 1000
    throw new GithubLimitError(resetsAt || Date.now() + (waitMs || DEFAULT_WAIT_MS))
  }
  throw new Error(`${url}: HTTP ${response.status}`)
}
