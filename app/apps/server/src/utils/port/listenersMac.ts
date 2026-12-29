import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/**
 * macOS: by lsof: `-a` ANDs the port and LISTEN state filters, `-Fp` prints
 * `p<pid>` for each match. lsof exits 1 when nothing matches.
 */
export async function listenersMac(port: number): Promise<number[]> {
  try {
    const { stdout } = await run(
      '/usr/sbin/lsof',
      ['-a', '-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fp'],
      { timeout: 5000 },
    )
    return stdout
      .split('\n')
      .filter((line) => /^p\d+$/.test(line))
      .map((line) => Number(line.slice(1)))
  } catch (error) {
    if ((error as { code?: unknown }).code === 1) return []
    throw error
  }
}
