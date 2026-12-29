import type { MixParamInfo, MixState, MixStrip } from '../../types'

/** The strips that can insert an effect, with their insert's address prefix (`ch/03/insert`). */
export function insertStrips(
  mix: MixState | undefined,
): { strip: MixStrip; section: string }[] {
  if (!mix) return []
  return [
    ...mix.channels,
    // A WING's aux ins, matrices and mains insert effects too; the others' have none.
    ...(mix.extraMains.length
      ? [...mix.returns, ...mix.matrices, ...mix.extraMains]
      : []),
    ...mix.buses,
    mix.main,
  ].map((strip) => ({ strip, section: `${strip.id}/insert` }))
}

/**
 * The strips whose insert is on and uses effects slot `slot` (X Air
 * `insert/fxslot` "Fx1A", X32 `insert/sel` "FX1L", WING `insert/fxslot` or
 * `insert/post/fxslot` "FX1").
 */
export function insertedOn(
  slot: number,
  strips: { strip: MixStrip; section: string }[],
  inserts: MixParamInfo[] | undefined,
): MixStrip[] {
  const at = (address: string) =>
    inserts?.find((info) => info.address === address)?.value
  const holds = (insert: string) => {
    if (at(`${insert}/on`) !== true) return false
    const chosen = at(`${insert}/fxslot`) ?? at(`${insert}/sel`)
    const match = typeof chosen === 'string' ? /^fx(\d+)/i.exec(chosen) : null
    return Number(match?.[1]) === slot
  }
  return strips
    .filter(({ section }) => holds(`/${section}`) || holds(`/${section}/post`))
    .map(({ strip }) => strip)
}
