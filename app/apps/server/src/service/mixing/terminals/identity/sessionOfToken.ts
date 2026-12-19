import { timingSafeEqual } from 'node:crypto'

import { sessionIdentities } from './sessionIdentities'

const same = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** The running session a bearer token is the own token of (compared in constant time); null for any other. */
export function sessionOfToken(token: string): string | null {
  if (!token.startsWith('chs_')) return null
  for (const [terminalId, identity] of sessionIdentities) {
    if (same(token, identity.token)) return terminalId
  }
  return null
}
