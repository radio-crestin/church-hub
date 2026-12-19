import { type StripPresetId, stripPreset } from '@church-hub/mixer-osc/presets'

import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { StripTarget } from '../types'

/** Buses and the main have a 6-band EQ; channels, the aux in and FX returns 4. */
const eqBandsOf = (target: StripTarget) =>
  target.kind === 'bus' || target.kind === 'main' ? 6 : 4

/** X AIR Edit's gate or compressor preset, or its EQ Reset, on a strip: one change, one Undo. */
export function applyStripPreset(
  target: StripTarget,
  preset: StripPresetId,
  writer: ToolWriter,
): Promise<TrackedResult> {
  return writeChanges(
    fieldChanges(target, { ...stripPreset(preset, eqBandsOf(target)) }),
    writer,
  )
}
