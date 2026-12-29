import type { OutputFamily } from '../../rooms/outputs/types'
import type { MixerOutputRef } from '../../rooms/types'

/** The number a console's routing names a mix by (X32 output sources, X Air send sources); null for one it hasn't. */
export function mixSourceOf(
  family: OutputFamily,
  { kind, number = 0 }: Pick<MixerOutputRef, 'kind' | 'number'>,
): number | null {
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
