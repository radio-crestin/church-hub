import { AGENT_TOKEN_KEY } from './agentTokenKey'
import { newAgentToken } from './newAgentToken'
import { upsertServerSecret } from '../../server-secrets/upsertServerSecret'
import { writeServerCommand } from '../analysis/writeServerCommand'

/**
 * A new agent token; agents set up with the old one must be set up again.
 * Python scripts read it from server.json, rewritten here so they keep working.
 */
export function rotateAgentToken(): string {
  const token = newAgentToken()
  upsertServerSecret(AGENT_TOKEN_KEY, token)
  writeServerCommand()
  return token
}
