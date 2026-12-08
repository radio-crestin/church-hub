/**
 * A build script's fetch that rides out a passing outage: a network error, a
 * timeout, 408, 429 or any 5xx (Cloudflare's 52x included) is tried again
 * after 2 s, 5 s and 10 s. Any other answer, OK or not, goes back to the
 * caller at once; the last try's answer or error goes back as it is.
 */
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000]

function isTransientStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

function get(url: string, timeoutMs: number): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
}

/** The answer, or why it is worth asking again. */
async function tryOnce(
  url: string,
  timeoutMs: number,
): Promise<Response | string> {
  try {
    const response = await get(url, timeoutMs)
    if (!isTransientStatus(response.status)) return response
    await response.body?.cancel()
    return String(response.status)
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export async function fetchWithRetry(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const attempts = RETRY_DELAYS_MS.length + 1
  for (const [index, delayMs] of RETRY_DELAYS_MS.entries()) {
    const result = await tryOnce(url, timeoutMs)
    if (result instanceof Response) return result
    process.stderr.write(
      `${url}: ${result} (attempt ${index + 1} of ${attempts}); retrying in ${delayMs / 1000} s\n`,
    )
    await Bun.sleep(delayMs)
  }
  return get(url, timeoutMs)
}
