import { createLogger } from '../logger'
import { executableNameOf } from '../process/executableNameOf'
import { parentPidOf } from '../process/parentPidOf'

const logger = createLogger('startup')

/** church-hub-sidecar as installed, or church-hub-sidecar-<triple>[.exe] as built. */
const SERVER = /^church-hub-sidecar(-[\w-]+)?(\.exe)?$/i
/** The desktop app, which starts it. */
const APP = /^church[- ]hub(\.exe)?$/i

/**
 * Whether the process is a server an earlier Church Hub left behind: the app
 * that started it is gone, or is the one that starts this server now. Told by
 * the programs' own files; when that can't be told, it isn't one.
 */
export function isLeftoverServer(pid: number): boolean {
  if (!SERVER.test(executableNameOf(pid) ?? '')) return false
  try {
    const parent = parentPidOf(pid)
    return parent === process.ppid || !APP.test(executableNameOf(parent) ?? '')
  } catch (error) {
    logger.warning(`Can't tell who started the server ${pid}: ${error}`)
    return false
  }
}
