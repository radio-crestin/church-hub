import type { UndoOptions, UndoResult } from './types'
import { undoChanges } from './undoChanges'
import { inConsoleTurn } from '../consoleTurn'
import { getChange } from '../log/getChange'
import { getResetsOf } from '../log/getResetsOf'

/** Undoes one logged change, an effect type change with the settings its new effect reset; null when there is no such change. */
export async function undoChange(
  id: number,
  options: UndoOptions,
): Promise<UndoResult | null> {
  return inConsoleTurn(async () => {
    const change = getChange(id)
    return change
      ? undoChanges([change, ...getResetsOf(change.id)], options)
      : null
  })
}
