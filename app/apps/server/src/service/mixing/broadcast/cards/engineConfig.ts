import type { MixCards } from './mixCards'
import type { BroadcastConfig } from '../types'

/** A mix as the engine takes it: each channel's sound input as the number of its card. */
export const engineConfig = (
  config: BroadcastConfig,
  { cardOf }: Pick<MixCards, 'cardOf'>,
) => ({
  ...config,
  channels: config.channels.map(({ device, ...channel }) => ({
    ...channel,
    card: cardOf(device),
  })),
})
