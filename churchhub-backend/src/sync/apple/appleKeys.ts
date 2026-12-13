import { createRemoteJWKSet } from 'jose'

const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

/** Apple's public keys (its JWKS), fetched once and cached per address. */
export function appleKeys(keysUrl: string): ReturnType<typeof createRemoteJWKSet> {
  let keys = keySets.get(keysUrl)
  if (!keys) {
    keys = createRemoteJWKSet(new URL(keysUrl))
    keySets.set(keysUrl, keys)
  }
  return keys
}
