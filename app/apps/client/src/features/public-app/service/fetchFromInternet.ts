/** A request that never reached its server: offline, or the network dropped. */
export class NetworkError extends Error {
  constructor(url: string, cause: unknown) {
    super(`No answer from ${url}`, { cause })
    this.name = 'NetworkError'
  }
}

/** `fetch`, its network failure (it rejects only then) told apart as a NetworkError. */
export async function fetchFromInternet(
  url: string | URL,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (error) {
    throw new NetworkError(String(url), error)
  }
}
