import type { SoloModel } from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../types'

/** The solo switch table a console uses: the practice mixer is an X32. */
export function soloModelOf(kind: ConsoleKind): SoloModel {
  return kind === 'xair' ? 'xair' : 'x32'
}
