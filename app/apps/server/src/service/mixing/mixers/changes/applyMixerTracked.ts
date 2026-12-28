import { randomUUID } from 'node:crypto'

import { configurationOf } from './configurationParam'
import { logMixerChanges } from './logMixerChanges'
import { readMixerValue } from './readMixerValue'
import type { MixerValue, MixerWriter } from './types'
import { writeConsoleValue } from './writeConsoleValue'
import { writeVirtualValue } from './writeVirtualValue'
import type { MixChange } from '../../changes/types'
import { writeConfigurationRow } from '../configurations/configurationRow'
import { findMixer } from '../configurations/findMixer'

export interface MixerApply extends MixerWriter {
  /** `undoOf`: the change it undoes. */
  changes: (MixerValue & { undoOf?: number })[]
  /** Changes sharing a group are undone together; made when omitted. */
  groupId?: string
}

/**
 * Changes mixers themselves (added, renamed, set up, removed), each logged in one group with the value it replaced.
 * What changes nothing is left out.
 */
export async function applyMixerTracked({
  changes,
  groupId = randomUUID(),
  ...writer
}: MixerApply): Promise<{ groupId: string; applied: MixChange[] }> {
  const applied: MixChange[] = []
  for (const { undoOf, ...change } of changes) {
    const before = readMixerValue(change)
    if (before === change.value) continue
    const configId = configurationOf(change.param)
    if (configId !== null) {
      const { mixer: kind, id } = change.target
      // A configuration of a mixer that is gone can't come back alone.
      findMixer({ kind, id })
      writeConfigurationRow({ kind, id }, configId, String(change.value))
    } else if (change.target.mixer === 'virtual')
      await writeVirtualValue(change)
    else await writeConsoleValue(change)
    const { target, param } = change
    const after = readMixerValue(change) ?? ''
    applied.push(
      ...logMixerChanges({ ...writer, groupId }, [
        { target, param, before, after, undoOf },
      ]),
    )
  }
  return { groupId, applied }
}
