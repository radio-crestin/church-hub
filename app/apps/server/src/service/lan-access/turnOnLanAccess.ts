import { isLanAccessOn, setLanAccessOn } from './lanAccessState'
import { type LanAccessStatus, lanAccessStatus } from './lanAccessStatus'
import { openLanListeners } from './openLanListeners'
import { probeLocalNetwork } from './probeLocalNetwork'

/**
 * For a link a device on the church network opens: lets the network reach
 * this computer, at once. The first time, the operating system asks (Windows
 * when the listeners open, macOS at the probe); its answer comes later, so
 * the status says not blocked until it is read again. Each later link only
 * listens on an address the computer has got since.
 */
export async function turnOnLanAccess(): Promise<LanAccessStatus> {
  const first = !isLanAccessOn()
  setLanAccessOn()
  openLanListeners()
  if (!first) return lanAccessStatus()
  if (process.platform === 'darwin' && !process.env.CHURCH_HUB_LISTEN_HOST) {
    await probeLocalNetwork()
  }
  return { on: true, blocked: false, platform: process.platform }
}
