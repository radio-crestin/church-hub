import { pad2 } from '@church-hub/mixer-osc'

import type { ChannelNames } from './sendCarries'
import type { RoutingSnapshot } from '../types'

export function xairNamesOf(snapshot: RoutingSnapshot): ChannelNames {
  const names: ChannelNames = {}
  for (let channel = 1; channel <= 16; channel++) {
    const name = snapshot.values[`/ch/${pad2(channel)}/config/name`]
    if (name !== undefined && name !== '') names[channel] = String(name)
  }
  return names
}
