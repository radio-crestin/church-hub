import type { BroadcastConfig } from '../../broadcast/types'

/** The parts of a virtual mixer that can be heard alone, as the audio process counts them. */
export const PART_KINDS = ['group', 'fx', 'channel'] as const

export type PartKind = (typeof PART_KINDS)[number]

/** The mixer's parts of one kind, in its order. */
export const partsOf = (config: BroadcastConfig, kind: PartKind) =>
  kind === 'group'
    ? config.groups
    : kind === 'fx'
      ? config.fx
      : config.channels
