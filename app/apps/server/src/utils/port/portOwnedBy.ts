import { holdsSocketLinux } from './holdsSocketLinux'
import { listenersOnPort } from './listenersOnPort'
import { listeningInodesLinux } from './listeningInodesLinux'

/** Whether this process (pid) is the one listening on the TCP port, on this computer. */
export async function portOwnedBy(port: number, pid: number): Promise<boolean> {
  if (process.platform === 'linux') {
    const inodes = listeningInodesLinux(port)
    return inodes.size > 0 && holdsSocketLinux(pid, inodes)
  }
  return (await listenersOnPort(port)).includes(pid)
}
