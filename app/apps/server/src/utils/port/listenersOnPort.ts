import { listenersLinux } from './listenersLinux'
import { listenersMac } from './listenersMac'
import { listenersWindows } from './listenersWindows'

/**
 * The processes that listen on the TCP port, never those only connected to
 * it. Another user's may be missing: the system doesn't tell.
 */
export async function listenersOnPort(port: number): Promise<number[]> {
  if (process.platform === 'win32') return listenersWindows(port)
  if (process.platform === 'darwin') return listenersMac(port)
  return listenersLinux(port)
}
