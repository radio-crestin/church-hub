import { channelOpen } from './channelOpen'
import type { RoutingSnapshot } from '../../routing/types'
import { usbSendCarries } from '../../routing/usbSendCarries'
import { xairSendOf } from '../../routing/xairSendOf'

export interface ConsoleState {
  source: number
  open: boolean
}

/**
 * Whether each USB input's channels are heard on the console: a socket is open while any channel taking it is, a
 * channel tap while that channel is. A send no channel decides (a bus, Main L/R, a tap before the channel's switch)
 * is left out, and the engine keeps it open.
 */
export function consoleStates(
  snapshot: RoutingSnapshot,
  sources: number[],
): ConsoleState[] {
  const read = (address: string) => snapshot.values[address]
  return sources.flatMap((source) => {
    if (snapshot.kind === 'xair') {
      const carries = xairSendOf(snapshot, source)
      if (carries.kind === 'channel' && carries.off) return []
    }
    const { channels } = usbSendCarries(snapshot, source)
    if (channels.length === 0) return []
    const open = channels.some((ch) => channelOpen(read, snapshot.kind, ch))
    return [{ source, open }]
  })
}
