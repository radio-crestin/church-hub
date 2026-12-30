import { isLeftoverServer } from './isLeftoverServer'
import { isPortFree } from './isPortFree'
import { listenersOnPort } from './listenersOnPort'
import { executableNameOf } from '../process/executableNameOf'

const TRIES = 6
const WAIT_MS = 500

const say = (message: string) =>
  // biome-ignore lint/suspicious/noConsole: startup log, which the desktop app reads
  console.log(`[startup] ${message}`)

/** The server's port is taken by programs that aren't Church Hub's to close; none named: the system doesn't tell. */
export class PortTakenError extends Error {
  constructor(
    readonly port: number,
    readonly programs: string[],
  ) {
    super(`Port ${port} is taken by ${programs.join(', ') || 'a program'}`)
  }
}

/**
 * Makes sure the server can have its port. Taken, only what is left of an
 * earlier Church Hub is closed; every other program there is left as it is,
 * and gets a moment to let go of it: an app that is just closing, or a port
 * Windows holds a little longer than its program. Then it throws, with the
 * programs that have it.
 */
export async function freeServerPort(port: number): Promise<void> {
  const left = new Set<number>()
  let holders: number[] = []
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    if (await isPortFree(port)) return
    holders = await holdersOf(port)
    for (const pid of holders) {
      if (left.has(pid)) continue
      if (!isLeftoverServer(pid)) {
        left.add(pid)
        continue
      }
      say(`Closing the server an earlier Church Hub left on ${port} (${pid})`)
      closeProcess(pid)
    }
    say(`Port ${port} still in use, waiting... (${attempt}/${TRIES})`)
    await Bun.sleep(WAIT_MS)
  }
  if (await isPortFree(port)) return
  throw new PortTakenError(
    port,
    holders.map((pid) => {
      const name = executableNameOf(pid)
      return name ? `${name} (${pid})` : `PID ${pid}`
    }),
  )
}

/** None when the system doesn't tell: nothing is closed then. */
async function holdersOf(port: number): Promise<number[]> {
  try {
    return await listenersOnPort(port)
  } catch (error) {
    say(`Can't tell which program has port ${port}: ${error}`)
    return []
  }
}

function closeProcess(pid: number): void {
  try {
    process.kill(pid, 'SIGKILL')
  } catch (error) {
    say(`It ended on its own meanwhile, or isn't this user's: ${error}`)
  }
}
