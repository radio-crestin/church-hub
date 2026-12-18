import { AGENT_TOKEN_KEY } from './agentTokenKey'
import { newAgentToken } from './newAgentToken'
import { upsertServerSecret } from '../../server-secrets/upsertServerSecret'

/** A new agent token; agents set up with the old one must be set up again. */
export function rotateAgentToken(): string {
  const token = newAgentToken()
  upsertServerSecret(AGENT_TOKEN_KEY, token)
  return token
}
