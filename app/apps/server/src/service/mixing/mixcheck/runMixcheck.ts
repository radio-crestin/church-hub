import { execFile } from 'node:child_process'

import { getDataDir } from '../../../utils/paths'
import { agentConnection } from '../agents/agentConnection'
import { readPythonState } from '../analysis/readPythonState'
import { updatePythonEnv } from '../analysis/updatePythonEnv'
import { MixingConflictError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import type { ToolCaller } from '../mcp/types'
import { TOKEN_ENV } from '../terminals/constants'
import { sessionIdentities } from '../terminals/identity/sessionIdentities'

/** A long service at its default 120 s per track takes a few minutes; more means something hangs. */
const MIXCHECK_TIMEOUT_MS = 10 * 60_000

export interface MixcheckArgs {
  /** A recording id, `latest`, or a capture's source file (`--source-file`). */
  recording?: string
  sourceFile?: string
  tracks?: (string | number)[]
  seconds?: number
  startS?: number
  endS?: number
  masking: boolean
}

function cliArgs(args: MixcheckArgs): string[] {
  return [
    '-m',
    'church_hub.mixcheck',
    ...(args.sourceFile
      ? ['--source-file', args.sourceFile]
      : [args.recording ?? 'latest']),
    ...(args.tracks?.length ? ['--tracks', ...args.tracks.map(String)] : []),
    ...(args.seconds !== undefined ? ['--seconds', String(args.seconds)] : []),
    ...(args.startS !== undefined ? ['--start', String(args.startS)] : []),
    ...(args.endS !== undefined ? ['--end', String(args.endS)] : []),
    ...(args.masking ? [] : ['--no-masking']),
    '--json',
  ]
}

/**
 * Runs church_hub.mixcheck in the agents' Python (python_env) without
 * blocking the server: an args array, never a shell, stopped when the caller
 * gives up. Its tool calls (it reads the recording through them) go out under
 * the caller's session token, so a proposals-only session's stay its own. Returns
 * mixcheck's JSON.
 */
export function runMixcheck(
  args: MixcheckArgs,
  caller: ToolCaller,
): Promise<Record<string, unknown>> {
  updatePythonEnv(caller)
  const state = readPythonState()
  if (state.status !== 'ready' || !state.python) {
    throw new MixingConflictError(
      `mixcheck needs Python for agents, which is ${state.status}: call python_env (install: true when it is missing or failed), then this again once it is ready.`,
    )
  }
  const session = caller.sessionId
    ? sessionIdentities.get(caller.sessionId)
    : undefined
  // This server's own stdio bridge, never server.json, which the last
  // Church Hub to start on this data folder wrote.
  const { stdio } = agentConnection()
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...stdio.env,
    CHURCH_HUB_MCP_COMMAND: JSON.stringify([stdio.command, ...stdio.args]),
    CHURCH_HUB_DATA_DIR: getDataDir(),
    ...(session && { [TOKEN_ENV]: session.token }),
  }
  const python = state.python
  return new Promise((resolve, reject) => {
    execFile(
      python,
      cliArgs(args),
      {
        env,
        timeout: MIXCHECK_TIMEOUT_MS,
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
        signal: caller.signal,
      },
      (error, stdout, stderr) => {
        if (!error) return resolve(JSON.parse(stdout))
        const tail = (stderr || error.message).trim().split('\n').slice(-6)
        mixingLogger.warn('mixcheck failed', { error: tail.join('\n') })
        reject(new Error(`mixcheck failed: ${tail.join('\n')}`))
      },
    )
  })
}
