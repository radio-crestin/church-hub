import type { ImportTake } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** The take to import: the one asked for (by id or label), else the newest in the edit. */
export function chooseTake(
  takes: ImportTake[],
  asked?: string,
): ImportTake | undefined {
  if (takes.length === 0) {
    if (asked)
      throw new MixingInputError(
        'This session holds one take: import it without choosing one.',
      )
    return undefined
  }
  if (asked) {
    const take = takes.find(
      (t) => t.id === asked || t.label.toLowerCase() === asked.toLowerCase(),
    )
    if (!take) {
      throw new MixingInputError(
        `No take "${asked}": the takes are ${takes
          .filter((t) => t.inEdit)
          .map((t) => t.id)
          .join(', ')}.`,
      )
    }
    if (!take.inEdit) {
      throw new MixingInputError(
        `${take.label} isn't in the edit any more (only its files are): put its clips back in the edit, or import its files as stems.`,
      )
    }
    return take
  }
  return takes.filter((t) => t.inEdit).at(-1)
}
