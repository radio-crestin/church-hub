import { type StripPresetId, stripPreset } from '@church-hub/mixer-osc/presets'

import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { mixerFamily } from '../family/mixerFamily'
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
  if (mixerFamily(connectedSession().address.kind) === 'wing') {
    throw new MixingInputError(
      "X AIR Edit's presets are for an X32's or an X Air's gates and compressors: on a WING set its own with mixing_gate, mixing_compressor or mixing_eq",
    )
  }
  return writeChanges(
    fieldChanges(target, { ...stripPreset(preset, eqBandsOf(target)) }),
    writer,
  )
}
