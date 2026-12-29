import type { ConsoleKind } from '../types'

/** A channel's main assign switch, after `/ch/NN/mix/`: `st` on an X32, `lr` on an X Air and on a WING (its Main 1). */
export function mainAssign(kind: ConsoleKind): 'st' | 'lr' {
  return kind === 'xair' || kind === 'wing' ? 'lr' : 'st'
}
