/** The FX return an X Air strip number is (1-4), or undefined for a channel or the aux return. */
export function xairFxReturnOf(strip: number): number | undefined {
  return strip >= 21 && strip <= 24 ? strip - 20 : undefined
}
