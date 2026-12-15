/** Until when GitHub's API is left alone, kept across reloads (ms since epoch). */
const RETRY_AT_KEY = 'church-hub:github-releases-retry-at'
/** How long to wait when GitHub doesn't say when its limit resets. */
const DEFAULT_BACKOFF_MS = 60 * 60 * 1000

/** True while an earlier answer asked us to wait (a rate limit). */
export function isGithubBackingOff(now = Date.now()): boolean {
  return now < Number(localStorage.getItem(RETRY_AT_KEY) ?? 0)
}

/**
 * Remembers a rate-limited answer (403 / 429): no request until the limit
 * resets (`x-ratelimit-reset`, in seconds), or an hour when it isn't given.
 * Returns when the next check may run.
 */
export function backOffGithub(response: Response, now = Date.now()): Date {
  const resetSeconds = Number(response.headers.get('x-ratelimit-reset'))
  const retryAt =
    resetSeconds > 0 ? resetSeconds * 1000 : now + DEFAULT_BACKOFF_MS
  localStorage.setItem(RETRY_AT_KEY, String(retryAt))
  return new Date(retryAt)
}
