import { portOwnedByLinux } from './portOwnedByLinux'
import { portOwnedByMac } from './portOwnedByMac'
import { portOwnedByWindows } from './portOwnedByWindows'

/** Whether this process (pid) is the one listening on the TCP port, on this computer. */
export async function portOwnedBy(port: number, pid: number): Promise<boolean> {
  if (process.platform === 'win32') return portOwnedByWindows(port, pid)
  if (process.platform === 'darwin') return portOwnedByMac(port, pid)
  return portOwnedByLinux(port, pid)
}
