import { analysisPaths } from './analysisPaths'
import { writeJsonFile } from './writeJsonFile'
import { agentConnection } from '../agents/agentConnection'
import { mixingLogger } from '../logger'

/**
 * How a Python script reaches Church Hub's tools (church_hub.connect() reads
 * it): `<data>/mixing/python/server.json`, written at every start and when
 * the agent token changes, readable by this account only. The same
 * stdio bridge an agent gets in Settings, with the agent token, so a script's
 * writes are an agent's (logged, undoable, under the safety rules).
 */
export function writeServerCommand(): void {
  const file = analysisPaths().python.server
  const { stdio } = agentConnection()
  writeJsonFile(
    file,
    {
      command: [stdio.command, ...stdio.args],
      env: stdio.env,
    },
    0o600,
  )
  mixingLogger.debug('Wrote how Python scripts start the MCP server', {
    file,
    command: stdio.command,
  })
}
