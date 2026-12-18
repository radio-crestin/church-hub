import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { mixingLogger } from '../../logger'
import { KILL_WAIT_MS } from '../constants'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const execFileAsync = promisify(execFile)

/** A signal to a process group; false when nothing is left in it. */
function signalGroup(pid: number, signal: NodeJS.Signals): boolean {
  try {
    process.kill(-pid, signal)
    return true
  } catch {
    return false
  }
}

/**
 * Windows: the program and every process it started (`taskkill /T /F`),
 * without blocking, so several terminals end together.
 */
async function killWindowsTree(pid: number): Promise<void> {
  try {
    await execFileAsync('taskkill', ['/T', '/F', '/PID', String(pid)], {
      timeout: 5000,
      windowsHide: true,
    })
  } catch (error) {
    // Already gone: taskkill exits 128.
    mixingLogger.debug('taskkill found nothing to end', {
      pid,
      error: String(error),
    })
  }
}

/**
 * Ends a terminal's program and what it started. On macOS and Linux the PTY
 * makes it a session leader, its group its pid: SIGHUP to the group,
 * `graceMs`, then SIGKILL to the group, so jobs it left in the background
 * end too. On Windows the ConPTY closes first (the caller's `closePty`),
 * then taskkill ends the tree. Resolves once the program has exited, or
 * after KILL_WAIT_MS at most.
 */
export async function endProcessTree(
  proc: Bun.Subprocess,
  closePty: () => void,
  graceMs: number,
): Promise<void> {
  if (process.platform === 'win32') {
    closePty()
    await killWindowsTree(proc.pid)
  } else {
    // The full grace even once the program is gone: a job it started may
    // still be running in the group.
    if (signalGroup(proc.pid, 'SIGHUP')) await sleep(graceMs)
    if (!signalGroup(proc.pid, 'SIGKILL') && proc.exitCode === null) {
      proc.kill('SIGKILL')
    }
    closePty()
  }
  await Promise.race([proc.exited, sleep(KILL_WAIT_MS)])
}
