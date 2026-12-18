import { timingSafeEqual } from 'node:crypto'

import { AGENT_TOKEN_KEY } from './agentTokenKey'
import { readServerSecret } from '../../server-secrets/readServerSecret'

/** Whether a bearer token is the agent token (compared in constant time). */
export function isAgentToken(token: string): boolean {
  if (!token.startsWith('cha_')) return false
  const saved = readServerSecret(AGENT_TOKEN_KEY)
  if (!saved) return false
  const a = Buffer.from(token)
  const b = Buffer.from(saved)
  return a.length === b.length && timingSafeEqual(a, b)
}
