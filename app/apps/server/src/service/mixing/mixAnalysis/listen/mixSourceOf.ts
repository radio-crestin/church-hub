import type { OutputFamily } from '../../rooms/outputs/types'
import type { MixerOutputRef } from '../../rooms/types'

/** The number a console's routing names a mix by (X32 output sources, X Air send sources, the left side of a WING's mix in its group); null for one it hasn't. */
export function mixSourceOf(
  family: OutputFamily,
  { kind, number = 0 }: Pick<MixerOutputRef, 'kind' | 'number'>,
): number | null {
  if (family === 'wing') return wingMixSource(kind, number)
  const x32 = family === 'x32'
  switch (kind) {
    case 'main-l':
      return x32 ? 1 : 36
    case 'main-r':
      return x32 ? 2 : 37
    case 'main-c':
      return x32 ? 3 : null
    case 'bus':
      return number >= 1 && number <= (x32 ? 16 : 6)
        ? (x32 ? 3 : 25) + number
        : null
    case 'matrix':
      return x32 && number >= 1 && number <= 6 ? 19 + number : null
    default:
      return null
  }
}

/** The group of sources a WING lists a mix in. */
export const wingMixGroup = (kind: MixerOutputRef['kind']): string =>
  kind === 'bus' ? 'BUS' : kind === 'matrix' ? 'MTX' : 'MAIN'

function wingMixSource(
  kind: MixerOutputRef['kind'],
  number: number,
): number | null {
  switch (kind) {
    case 'main-l':
      return 1
    case 'main-r':
      return 2
    case 'bus':
      return number >= 1 && number <= 16 ? number * 2 - 1 : null
    case 'matrix':
      return number >= 1 && number <= 8 ? number * 2 - 1 : null
    default:
      return null
  }
}
