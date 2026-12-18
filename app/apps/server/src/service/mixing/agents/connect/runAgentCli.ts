import { execFile } from 'node:child_process'

import { agentSearchPath } from '../cli/agentSearchPath'

/** An agent's command that didn't succeed; its message never holds the token. */
export class AgentCliError extends Error {}

/** `claude mcp add` and `codex mcp add` answer in a second or two; a hung one is stopped. */
const TIMEOUT_MS = 30_000

/** What cmd.exe would read as its own syntax in a `.cmd` or `.bat` program's arguments. */
const CMD_SYNTAX = /["%&|<>^\r\n]/

/**
 * Runs an agent's program with an argument list, never through a shell,
 * with the PATH its installer expects. `secret` (the agent token) is taken
 * out of anything said back. Windows runs a `.cmd` program (an npm install)
 * through cmd.exe, which would read `&` or `%` in an argument as its own:
 * such an argument is refused instead.
 */
export function runAgentCli(
  program: string,
  args: string[],
  secret: string,
): Promise<string> {
  const redact = (text: string) => text.replaceAll(secret, '••••')
  if (/\.(cmd|bat)$/i.test(program) && args.some((a) => CMD_SYNTAX.test(a))) {
    return Promise.reject(
      new AgentCliError(
        'Church Hub’s folder has a character the agent’s program can’t take: copy the setup by hand instead',
      ),
    )
  }
  return new Promise((resolve, reject) => {
    execFile(
      program,
      args,
      {
        timeout: TIMEOUT_MS,
        windowsHide: true,
        env: { ...process.env, PATH: agentSearchPath() },
      },
      (error, stdout, stderr) => {
        if (!error) return resolve(redact(String(stdout)))
        // The error's own message repeats the command line, token included.
        const said = redact(String(stderr || stdout).trim())
        reject(
          new AgentCliError(
            error.killed
              ? 'The agent’s program didn’t answer'
              : said || 'The agent’s program failed',
          ),
        )
      },
    )
  })
}
