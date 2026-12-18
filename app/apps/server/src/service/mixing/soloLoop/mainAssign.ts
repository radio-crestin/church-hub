import type { ConsoleKind } from '../types'

/** A channel's main assign switch, after `/ch/NN/mix/`: `st` on an X32, `lr` on an X Air. */
export function mainAssign(kind: ConsoleKind): 'st' | 'lr' {
  return kind === 'xair' ? 'lr' : 'st'
}
