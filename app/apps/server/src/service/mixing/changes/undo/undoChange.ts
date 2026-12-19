import type { UndoOptions, UndoResult } from './types'
import { undoChanges } from './undoChanges'
import { inConsoleTurn } from '../consoleTurn'
import { getChange } from '../log/getChange'

/** Undoes one logged change; null when there is no such change. */
export async function undoChange(
  id: number,
  options: UndoOptions,
): Promise<UndoResult | null> {
  return inConsoleTurn(async () => {
    const change = getChange(id)
    return change ? undoChanges([change], options) : null
  })
}
