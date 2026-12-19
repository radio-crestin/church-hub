/** A Host FX meter's key in the levels frame: a slot's `in` or `out`, or one effect's gain reduction. */
export function meterId(slotId: string, what: string): string {
  return `hostfx:${slotId}:${what}`
}
