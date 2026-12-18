/**
 * Addresses a routing plan never writes: the USB sends something else holds (a Host FX slot, a solo loop, a
 * monitor mix). Church Hub has none of those yet, so nothing is reserved.
 */
export const RESERVED_ADDRESSES: ReadonlySet<string> = new Set<string>()
