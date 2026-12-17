import { isFirewallBlocking } from './isFirewallBlocking'
import { isLanAccessOn } from './lanAccessState'
import { probeLocalNetwork } from './probeLocalNetwork'

export interface LanAccessStatus {
  /** Devices on the church network may reach this computer (Church Hub's side). */
  on: boolean
  /** The operating system keeps them out: not allowed, or refused. */
  blocked: boolean
  /** Where to allow it when blocked: this computer's operating system. */
  platform: NodeJS.Platform
}

/** Whether the operating system lets the network in, as far as it tells. */
export async function isLanBlocked(): Promise<boolean> {
  if (process.env.CHURCH_HUB_LISTEN_HOST) return false
  if (process.platform === 'darwin') return !(await probeLocalNetwork())
  if (process.platform === 'win32') return isFirewallBlocking()
  return false
}

export async function lanAccessStatus(): Promise<LanAccessStatus> {
  const on = isLanAccessOn()
  return {
    on,
    blocked: on && (await isLanBlocked()),
    platform: process.platform,
  }
}
