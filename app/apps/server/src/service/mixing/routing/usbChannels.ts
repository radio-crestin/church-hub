import type { RoutingKind } from './types'

/** USB channels the console's audio interface has, each way. */
export const USB_CHANNELS: Record<RoutingKind, number> = { x32: 32, xair: 18 }
