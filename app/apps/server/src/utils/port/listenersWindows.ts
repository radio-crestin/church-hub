import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** A listening socket's foreign address in netstat: it has no peer. */
const NO_PEER = new Set(['0.0.0.0:0', '[::]:0'])

/**
 * Windows: by `netstat -ano`: `TCP <local> <foreign> <state> <pid>`. A
 * listening socket is told by its empty foreign address, since the state's
 * word is in Windows' language.
 */
export async function listenersWindows(port: number): Promise<number[]> {
  const { stdout } = await run('netstat.exe', ['-ano'], {
    timeout: 10_000,
    windowsHide: true,
  })
  const pids = stdout.split(/\r?\n/).flatMap((line) => {
    const [protocol, local, foreign, ...rest] = line.trim().split(/\s+/)
    const listens =
      protocol === 'TCP' &&
      local?.endsWith(`:${port}`) === true &&
      NO_PEER.has(foreign ?? '')
    return listens ? [Number(rest.at(-1))] : []
  })
  return [...new Set(pids)]
}
