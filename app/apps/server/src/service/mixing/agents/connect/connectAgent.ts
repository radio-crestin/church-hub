import { connectAgentArgs } from './connectAgentArgs'
import { AgentCliError, runAgentCli } from './runAgentCli'
import { mixingLogger } from '../../logger'
import { agentConnection } from '../agentConnection'
import type { CliAgentId } from '../cli/agentIds'
import { findAgentProgram } from '../cli/findAgentProgram'

/**
 * Registers Church Hub's MCP server in the agent's own config, with its own
 * command (`claude mcp add`, `codex mcp add`), for whoever runs Church Hub
 * on this computer. The route lets only an administrator on this computer
 * call it: it writes that person's agent config.
 */
export async function connectAgent(agent: CliAgentId): Promise<void> {
  const program = findAgentProgram(agent)
  if (!program)
    throw new AgentCliError('The agent isn’t installed on this computer')
  const connection = agentConnection()
  const { remove, add } = connectAgentArgs(agent, connection)
  // Nothing to remove the first time: that one fails, and that's fine.
  await runAgentCli(program, remove, connection.token).catch((error) =>
    mixingLogger.debug('No earlier agent registration removed', {
      agent,
      error: String(error),
    }),
  )
  await runAgentCli(program, add, connection.token)
  mixingLogger.info('An agent was connected to Mixing', { agent })
}
