import type { RoutingKind } from './types'

/** USB channels the console's audio interface has, each way. */
export const USB_CHANNELS: Record<RoutingKind, number> = {
  x32: 32,
  xair: 18,
  wing: 48,
}

/** Input channels that can play from USB. X Air: 1-16, and 17-18 the aux return (a stereo pair). WING: any of its 40 channels, from any of its 48. */
export const PLAYBACK_CHANNELS: Record<RoutingKind, number> = {
  x32: 32,
  xair: 18,
  wing: 40,
}
