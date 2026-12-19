import type { ConsoleKind, MixParamInfo, MixState, MixStrip } from '../../types'

const pad2 = (n: number) => String(n).padStart(2, '0')

/** A strip's path as the console's addresses name it: `ch/03`, an X Air's `bus/2` and `lr`, an X32's `bus/02` and `main/st`. */
function stripPath(
  kind: ConsoleKind | undefined,
  strip: MixStrip,
): string | null {
  const xair = kind === 'xair'
  if (strip.kind === 'channel') return `ch/${pad2(strip.number)}`
  if (strip.kind === 'bus')
    return xair ? `bus/${strip.number}` : `bus/${pad2(strip.number)}`
  if (strip.kind === 'main') return xair ? 'lr' : 'main/st'
  return null
}

/** The strips that can insert an effect, with their insert's address prefix (`ch/03/insert`). */
export function insertStrips(
  kind: ConsoleKind | undefined,
  mix: MixState | undefined,
): { strip: MixStrip; section: string }[] {
  if (!mix) return []
  return [...mix.channels, ...mix.buses, mix.main].flatMap((strip) => {
    const path = stripPath(kind, strip)
    return path ? [{ strip, section: `${path}/insert` }] : []
  })
}

/**
 * The strips whose insert is on and uses effects slot `slot` (X Air
 * `insert/fxslot` "Fx1A", X32 `insert/sel` "FX1L").
 */
export function insertedOn(
  slot: number,
  strips: { strip: MixStrip; section: string }[],
  inserts: MixParamInfo[] | undefined,
): MixStrip[] {
  const at = (address: string) =>
    inserts?.find((info) => info.address === address)?.value
  return strips
    .filter(({ section }) => {
      if (at(`/${section}/on`) !== true) return false
      const chosen = at(`/${section}/fxslot`) ?? at(`/${section}/sel`)
      const match = typeof chosen === 'string' ? /^fx(\d)/i.exec(chosen) : null
      return Number(match?.[1]) === slot
    })
    .map(({ strip }) => strip)
}
