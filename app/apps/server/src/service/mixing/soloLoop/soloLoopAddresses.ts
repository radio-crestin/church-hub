import { CARD_ROUTING_BLOCKS, pad2 } from '@church-hub/mixer-osc'

import { mainAssign } from './mainAssign'
import { soloLoopSends } from './soloLoopSends'
import type { ConsoleKind } from '../types'

/** What checkSoloLoop reads for these channels: mute, main assign, every send, the USB return, the DCAs. */
export function soloLoopAddresses(
  kind: ConsoleKind,
  channels: number[],
): string[] {
  const strip = channels.flatMap((channel) => {
    const ch = `/ch/${pad2(channel)}`
    return [
      `${ch}/mix/on`,
      `${ch}/mix/${mainAssign(kind)}`,
      `${ch}/grp/dca`,
      ...soloLoopSends(kind).map((send) => `${ch}/mix/${send.index}/level`),
      ...(kind === 'xair' ? [`${ch}/preamp/rtnsw`] : []),
      ...(kind === 'wing'
        ? ['srcgrp', 'altgrp', 'altsrc'].map((f) => `${ch}/config/${f}`)
        : []),
    ]
  })
  if (kind === 'xair' || kind === 'wing') return strip
  return [
    ...strip,
    '/config/routing/routswitch',
    ...CARD_ROUTING_BLOCKS.map((block) => `/config/routing/IN/${block}`),
    ...CARD_ROUTING_BLOCKS.map((block) => `/config/routing/PLAY/${block}`),
  ]
}
