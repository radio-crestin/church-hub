import { AGENT_PROGRAMS, type CliAgentId } from './agentIds'
import { agentSearchPath } from './agentSearchPath'

/**
 * Test servers only: the one folder agents' programs are looked for in, so
 * the e2e specs use stand-ins and never the real `claude` or `codex`.
 */
const TEST_BIN_DIR = process.env.CHURCH_HUB_TEST_AGENT_BIN_DIR

/**
 * The full path of an agent's program, found without a shell (`claude.exe`
 * or `codex.cmd` on Windows too); null when it isn't installed.
 */
export function findAgentProgram(agent: CliAgentId): string | null {
  return Bun.which(AGENT_PROGRAMS[agent], {
    PATH: TEST_BIN_DIR ?? agentSearchPath(),
  })
}
