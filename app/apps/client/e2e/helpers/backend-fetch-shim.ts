/**
 * Loaded into the specs' backend (bun --preload, SyncService), never part
 * of the backend: better-auth calls Google's and Apple's token and key
 * endpoints at fixed addresses, so those calls go to the specs' stand-ins
 * named by the backend's environment (FakeGoogle, FakeApple serviceEnv).
 */
const REWRITES: [from: string, to: string | undefined][] = [
  ['https://oauth2.googleapis.com/token', process.env.GOOGLE_TOKEN_URL],
  ['https://www.googleapis.com/oauth2/v3/certs', process.env.GOOGLE_CERTS_URL],
  ['https://appleid.apple.com/auth/token', process.env.APPLE_TOKEN_URL],
  ['https://appleid.apple.com/auth/keys', process.env.APPLE_KEYS_URL],
]

const realFetch = globalThis.fetch

function rewrite(url: string): string | null {
  for (const [from, to] of REWRITES) {
    if (to && url.startsWith(from)) return to + url.slice(from.length)
  }
  return null
}

globalThis.fetch = Object.assign(
  (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    const target = rewrite(url)
    if (!target) return realFetch(input, init)
    return realFetch(
      input instanceof Request ? new Request(target, input) : target,
      init,
    )
  },
  realFetch,
)
