import type { ToolWriter } from './types'
import { applyTracked } from '../changes/applyTracked'
import type { TrackedResult } from '../changes/types'
import { MixingInputError } from '../console/mixingErrors'
import { requireSetupPermission } from '../console/requireSetupPermission'
import type { MixParamValue, MixTarget, MixValue } from '../types'

/** Parameters of one target by name (`gate/thr`), undefined for the ones left as they are. */
export type MixFields = Record<string, MixParamValue | undefined>

/** The changes these fields make on a target, the ones given only. */
export function fieldChanges(target: MixTarget, fields: MixFields): MixValue[] {
  return Object.entries(fields).flatMap(([param, value]) =>
    value === undefined ? [] : [{ target, param, value }],
  )
}

/** Writes a tool's changes as one group through the one tracked write path (log, undo, safety rules); the console's setup only with `mixing.setup`. */
export function writeChanges(
  changes: MixValue[],
  { permissions, ...writer }: ToolWriter,
): Promise<TrackedResult> {
  if (changes.length === 0) {
    throw new MixingInputError('Nothing to change: give at least one value')
  }
  requireSetupPermission(changes, permissions)
  return applyTracked({ ...writer, changes })
}
