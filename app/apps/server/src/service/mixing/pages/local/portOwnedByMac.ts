import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/**
 * Whether the process listens on the TCP port, by lsof: `-a` ANDs the port,
 * LISTEN state and pid filters, `-Fp` prints `p<pid>` for a match. lsof exits
 * 1 when nothing matches.
 */
export async function portOwnedByMac(
  port: number,
  pid: number,
): Promise<boolean> {
  try {
    const { stdout } = await run(
      '/usr/sbin/lsof',
      ['-a', '-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-p', String(pid), '-Fp'],
      { timeout: 5000 },
    )
    return stdout.split('\n').includes(`p${pid}`)
  } catch (error) {
    if ((error as { code?: unknown }).code === 1) return false
    throw error
  }
}
