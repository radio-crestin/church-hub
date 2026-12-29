import type { ConsoleKind, MixParamValue } from '../types'

export interface InsertInput {
  on?: boolean
  /** Which effect slot, as the console names it. */
  sel?: string
  /** Before or after the EQ (a WING: the fader): PRE or POST. */
  pos?: string
}

/**
 * A strip's insert as the console names it: one insert moved before or after
 * the EQ on an X32 or X Air; two of them on a WING, before and after the fader,
 * where `pos` says which.
 */
export function insertFields(
  kind: ConsoleKind,
  { on, sel, pos }: InsertInput,
): Record<string, MixParamValue | undefined> {
  if (kind === 'wing') {
    const insert = pos?.toUpperCase() === 'POST' ? 'insert/post' : 'insert'
    return { [`${insert}/fxslot`]: sel, [`${insert}/on`]: on }
  }
  return {
    'insert/on': on,
    [kind === 'xair' ? 'insert/fxslot' : 'insert/sel']: sel,
    'insert/pos': pos,
  }
}
