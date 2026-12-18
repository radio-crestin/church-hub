import type { RoutingHolder } from './types'

/** What runs on each console now and holds its routing (a recording, the playback), by console id. */
export const routingHolders = new Map<string, RoutingHolder>()
