const MAX_REDIRECTS = 3

/**
 * A GET that follows a redirect only to `redirectsTo`: any other address is
 * refused, by its host, before anything is asked of it.
 */
export async function fetchWithin(
  address: string,
  { redirectsTo = [], ...init }: RequestInit & { redirectsTo?: string[] }
): Promise<Response> {
  let url = new URL(address)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url, { ...init, redirect: 'manual' }).catch((error: Error) => {
      const cause = error.cause instanceof Error ? error.cause.message : error.message
      throw new Error(`${url.host} can't be reached: ${cause}`)
    })
    const location = response.headers.get('Location')
    if (response.status < 300 || response.status > 399 || !location) return response
    await response.body?.cancel()
    const next = new URL(location, url)
    if (!redirectsTo.includes(next.origin)) {
      throw new Error(`${url.origin}${url.pathname} redirects to ${next.origin}, which is not allowed`)
    }
    url = next
  }
  throw new Error(`${address} redirects too many times`)
}
