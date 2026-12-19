import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** A listening socket's foreign address in netstat: it has no peer. */
const NO_PEER = new Set(['0.0.0.0:0', '[::]:0'])

/**
 * Whether the process listens on the TCP port, by `netstat -ano`: `TCP
 * <local> <foreign> <state> <pid>`. A listening socket is told by its empty
 * foreign address, since the state's word is in Windows' language.
 */
export async function portOwnedByWindows(
  port: number,
  pid: number,
): Promise<boolean> {
  const { stdout } = await run('netstat.exe', ['-ano'], {
    timeout: 10_000,
    windowsHide: true,
  })
  return stdout.split(/\r?\n/).some((line) => {
    const fields = line.trim().split(/\s+/)
    return (
      fields[0] === 'TCP' &&
      fields[1]?.endsWith(`:${port}`) === true &&
      NO_PEER.has(fields[2] ?? '') &&
      fields.at(-1) === String(pid)
    )
  })
}
