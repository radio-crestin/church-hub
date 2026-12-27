import type { ToolWriter } from './types'
import { writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import type { MixParamValue, MixValue } from '../types'

export type ParameterWrite =
  | { address: string; value: MixParamValue }
  | MixValue

/**
 * Sets parameters, by OSC address or by target and name, as one undoable
 * group, through the safety rules for the assistant. With a `gesture` (a
 * control dragged by hand) the drag is logged as one change. AI Mixing:
 * osc_set_parameter, osc_set_live, /osc-set.
 */
export async function setParameters(
  writes: ParameterWrite[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes = writes.map((write) =>
    'address' in write
      ? { ...mixParamOfAddress(write.address), value: write.value }
      : write,
  )
  return writeChanges(changes, writer)
}
