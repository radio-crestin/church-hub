import { type LanAccessStatus, lanAccessStatus } from './lanAccessStatus'
import { letNetworkIn } from './letNetworkIn'

/**
 * Lets the church network in and says whether the operating system does too.
 * When it asks only now, its answer comes later, so the status says it isn't
 * known until it is read again: Windows blocks the program from the moment
 * it asks.
 */
export async function turnOnLanAccess(): Promise<LanAccessStatus> {
  return (await letNetworkIn())
    ? { on: true, blocked: null, platform: process.platform }
    : lanAccessStatus()
}
