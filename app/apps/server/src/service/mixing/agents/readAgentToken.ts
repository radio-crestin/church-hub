import { AGENT_TOKEN_KEY } from './agentTokenKey'
import { newAgentToken } from './newAgentToken'
import { readServerSecret } from '../../server-secrets/readServerSecret'
import { upsertServerSecret } from '../../server-secrets/upsertServerSecret'

/**
 * The token agents on this computer connect with (Settings › Connect an agent),
 * made the first time it is asked for.
 */
export function readAgentToken(): string {
  const saved = readServerSecret(AGENT_TOKEN_KEY)
  if (saved) return saved
  const token = newAgentToken()
  upsertServerSecret(AGENT_TOKEN_KEY, token)
  return token
}
