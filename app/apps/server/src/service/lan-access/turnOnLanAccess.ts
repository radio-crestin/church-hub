import { isLanAccessOn, setLanAccessOn } from './lanAccessState'
import { type LanAccessStatus, lanAccessStatus } from './lanAccessStatus'
import { openLanListeners } from './openLanListeners'
import { probeLocalNetwork } from './probeLocalNetwork'

/**
 * For a link a device on the church network opens: lets the network reach
 * this computer, at once. The first time, the operating system asks (Windows
 * when the listeners open, macOS at the probe); its answer comes later, so
 * the status says it isn't known until it is read again: Windows blocks the
 * program from the moment it asks. Each later link only listens on an address
 * the computer has got since.
 */
export async function turnOnLanAccess(): Promise<LanAccessStatus> {
  const first = !isLanAccessOn()
  setLanAccessOn()
  openLanListeners()
  const { platform } = process
  const asks =
    first &&
    !process.env.CHURCH_HUB_LISTEN_HOST &&
    (platform === 'darwin' || platform === 'win32')
  if (!asks) return lanAccessStatus()
  if (platform === 'darwin') await probeLocalNetwork()
  return { on: true, blocked: null, platform }
}
