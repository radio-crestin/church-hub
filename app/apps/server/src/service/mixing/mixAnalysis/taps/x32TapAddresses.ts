import { pad2 } from '@church-hub/mixer-osc'

import {
  X32_OUTPUT_SETS,
  x32OutputIndexes,
} from '../../hostfx/plan/x32OutputSets'

/** Every X32 output's tap (`/outputs/p16/09/pos`): what a capture at a tap point reads besides the routing. */
export function x32TapAddresses(): string[] {
  return X32_OUTPUT_SETS.flatMap((set) =>
    x32OutputIndexes(set).map(
      (i) => `/outputs/${set.port}/${pad2(set.first + i)}/pos`,
    ),
  )
}
