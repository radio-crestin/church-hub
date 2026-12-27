import type { MixStrip } from '~/features/mixing/types'

const strip = (kind: 'channel' | 'main', number: number): MixStrip => ({
  id: `${kind}:${number}`,
  kind,
  number,
  name: '',
  color: '',
  on: true,
  level: 0,
  pan: 0,
  dcas: [],
  muteGroups: [],
})

/** The channels and the main volume of a mixer that isn't connected: known only by their numbers. */
export const numberedStrips = (channels: number): MixStrip[] => [
  ...Array.from({ length: channels }, (_, i) => strip('channel', i + 1)),
  strip('main', 0),
]
