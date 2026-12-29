import type { RoutingKind } from '../../routing/types'

/** How many channels, DCAs and mute groups decide whether a channel is open on each console. */
export const FOLLOW_SIZES: Record<
  RoutingKind,
  { channels: number; dcas: number; muteGroups: number }
> = {
  x32: { channels: 32, dcas: 8, muteGroups: 6 },
  xair: { channels: 16, dcas: 4, muteGroups: 4 },
  wing: { channels: 40, dcas: 16, muteGroups: 8 },
}
