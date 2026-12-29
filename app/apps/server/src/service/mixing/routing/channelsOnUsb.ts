import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { blockChannels } from './blockChannels'
import type { RoutingSnapshot } from './types'
import { PLAYBACK_CHANNELS } from './usbChannels'
import { wingUsbReturn } from './wing/planWingPlayback'
import { x32InputSet } from './x32InputSet'
import { xairAddress } from './xairAddresses'

/** Which channels take their signal from USB now (X Air 17-18: the aux return). */
export function channelsOnUsb(snapshot: RoutingSnapshot): number[] {
  if (snapshot.kind === 'xair') {
    const on = (strip: number) =>
      snapshot.values[xairAddress.returnSwitch(strip)] === 'ON'
    const channels = Array.from({ length: 16 }, (_, i) => i + 1).filter(on)
    return on(17) ? [...channels, 17, 18] : channels
  }
  if (snapshot.kind === 'wing') {
    return Array.from(
      { length: PLAYBACK_CHANNELS.wing },
      (_, i) => i + 1,
    ).filter((channel) => wingUsbReturn(snapshot.values, channel) !== null)
  }
  const set = x32InputSet(snapshot)
  return CARD_ROUTING_BLOCKS.flatMap((block) =>
    String(snapshot.values[`/config/routing/${set}/${block}`] ?? '').startsWith(
      'CARD',
    )
      ? blockChannels(block)
      : [],
  )
}
