import type { MixWriter } from './types'
import { applyTracked } from '../changes/applyTracked'
import type { TrackedResult } from '../changes/types'
import { MixingInputError } from '../console/mixingErrors'
import type { MixParamValue, MixTarget, MixValue } from '../types'

/** Parameters of one target by name (`gate/thr`), undefined for the ones left as they are. */
export type MixFields = Record<string, MixParamValue | undefined>

/** The changes these fields make on a target, the ones given only. */
export function fieldChanges(target: MixTarget, fields: MixFields): MixValue[] {
  return Object.entries(fields).flatMap(([param, value]) =>
    value === undefined ? [] : [{ target, param, value }],
  )
}

/** Writes changes as one group through the one tracked write path (log, undo, safety rules). */
export function writeChanges(
  changes: MixValue[],
  writer: MixWriter,
): Promise<TrackedResult> {
  if (changes.length === 0) {
    throw new MixingInputError('Nothing to change: give at least one value')
  }
  return applyTracked({ ...writer, changes })
}
