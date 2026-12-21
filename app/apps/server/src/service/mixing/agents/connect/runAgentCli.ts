import { agentSearchPath } from '../cli/agentSearchPath'
import { checkBatchArgs } from '../cli/checkBatchArgs'

/** An agent's command that didn't succeed; its message never holds the token. */
export class AgentCliError extends Error {}

/** `claude mcp add` and `codex mcp add` answer in a second or two; a hung one is stopped. */
const TIMEOUT_MS = 30_000

function spawnAgent(program: string, args: string[]) {
  try {
    return Bun.spawn([program, ...args], {
      env: { ...process.env, PATH: agentSearchPath() },
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: TIMEOUT_MS,
      windowsHide: true,
    })
  } catch (error) {
    // Its message would repeat the command line, token included.
    throw new AgentCliError(
      `The agent’s program couldn’t start (${(error as { code?: string }).code ?? 'unknown error'})`,
    )
  }
}

/**
 * Runs an agent's program with an argument list, never through a shell,
 * with the PATH its installer expects. `secret` (the agent token) is taken
 * out of anything said back. Bun.spawn runs a `.cmd` program (an npm
 * install on Windows) through cmd.exe, as node:child_process won't
 * (EINVAL); an argument cmd.exe would read as its own syntax is refused
 * first (checkBatchArgs).
 */
export async function runAgentCli(
  program: string,
  args: string[],
  secret: string,
): Promise<string> {
  const redact = (text: string) => text.replaceAll(secret, '••••')
  try {
    checkBatchArgs(program, args)
  } catch {
    throw new AgentCliError(
      'Church Hub’s folder has a character the agent’s program can’t take: copy the setup by hand instead',
    )
  }
  const proc = spawnAgent(program, args)
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (code === 0) return redact(stdout)
  const said = redact((stderr || stdout).trim())
  throw new AgentCliError(
    proc.signalCode
      ? 'The agent’s program didn’t answer'
      : said || 'The agent’s program failed',
  )
}
