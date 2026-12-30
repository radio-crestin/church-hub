import { isLanAccessOn, setLanAccessOn } from './lanAccessState'
import { openLanListeners } from './openLanListeners'
import { probeLocalNetwork } from './probeLocalNetwork'

/**
 * For a link a device on the church network opens: lets the network reach
 * this computer, at once. The first time, the operating system asks (Windows
 * when the listeners open, macOS at the probe): true then. Each later link
 * only listens on an address the computer has got since. It never waits for
 * the firewall's rules, which a slow Windows PC reads for many seconds.
 */
export async function letNetworkIn(): Promise<boolean> {
  const first = !isLanAccessOn()
  setLanAccessOn()
  openLanListeners()
  if (!first || process.env.CHURCH_HUB_LISTEN_HOST) return false
  if (process.platform === 'darwin') await probeLocalNetwork()
  return process.platform === 'darwin' || process.platform === 'win32'
}
