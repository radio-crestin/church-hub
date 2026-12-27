import { isFirewallBlocking } from './isFirewallBlocking'
import { isLinuxFirewallOn } from './isLinuxFirewallOn'
import { isLanAccessOn } from './lanAccessState'
import { probeLocalNetwork } from './probeLocalNetwork'

export interface LanAccessStatus {
  /** Devices on the church network may reach this computer (Church Hub's side). */
  on: boolean
  /**
   * The operating system keeps them out: not allowed, or refused. Null when
   * it can't be told: its rules can't be read, or its question is unanswered.
   */
  blocked: boolean | null
  /** Where to allow it when blocked: this computer's operating system. */
  platform: NodeJS.Platform
}

/** Whether the operating system keeps the network out; null when it can't be told. */
export async function isLanBlocked(): Promise<boolean | null> {
  if (process.env.CHURCH_HUB_LISTEN_HOST) return false
  if (process.platform === 'darwin') return !(await probeLocalNetwork())
  if (process.platform === 'win32') return isFirewallBlocking()
  // Its rules need root to read, so with one on it can't be told.
  return (await isLinuxFirewallOn()) ? null : false
}

export async function lanAccessStatus(): Promise<LanAccessStatus> {
  const on = isLanAccessOn()
  return {
    on,
    blocked: on && (await isLanBlocked()),
    platform: process.platform,
  }
}
