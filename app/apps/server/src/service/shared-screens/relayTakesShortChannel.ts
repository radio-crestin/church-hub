import { relayViewers } from './relayClient'
import { sharedScreenChannel } from './sharedScreenChannel'

/**
 * Whether the relay takes this key's short (v2) channel: it counts its
 * viewers. A relay before short links answers 404 (its channel pattern was
 * v1 only), the Worker 503, one away nothing; the share's link then stays
 * long (v1), which every web app opens. Development and review builds name
 * the hub's relay too, so this follows what the hub runs, not this build.
 */
export async function relayTakesShortChannel(
  publishKey: string,
): Promise<boolean> {
  const channel = sharedScreenChannel({ publishKey, channelVersion: 2 })
  return (await relayViewers(publishKey, channel)) !== null
}
