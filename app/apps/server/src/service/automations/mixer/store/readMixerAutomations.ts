import { getRawDatabase } from '../../../../db'
import type { MixerRef } from '../../../mixing/mixers/types'
import type { MixValue } from '../../../mixing/types'
import type { AtEnd, MixerAutomation, MixerTrigger } from '../../types'

interface MixerAutomationRow {
  id: number
  trigger_kind: MixerTrigger['kind']
  trigger_keys: string
  mixer_kind: MixerRef['kind'] | null
  mixer_id: string | null
  mix_values: string
  at_end: AtEnd
  is_enabled: number
  updated_at: number
}

function toTrigger(row: MixerAutomationRow): MixerTrigger {
  const keys = JSON.parse(row.trigger_keys)
  switch (row.trigger_kind) {
    case 'always':
      return { kind: 'always' }
    case 'scene':
      return { kind: 'scene', scenes: keys as string[] }
    case 'song':
      return { kind: 'song', songIds: keys as number[] }
  }
}

const toAutomation = (row: MixerAutomationRow): MixerAutomation => ({
  id: row.id,
  trigger: toTrigger(row),
  mixer:
    row.mixer_kind && row.mixer_id
      ? { kind: row.mixer_kind, id: row.mixer_id }
      : null,
  values: JSON.parse(row.mix_values) as MixValue[],
  atEnd: row.at_end,
  enabled: row.is_enabled === 1,
  updatedAt: row.updated_at,
})

/** Every mixer automation, the oldest first. */
export function readMixerAutomations(): MixerAutomation[] {
  return getRawDatabase()
    .query<MixerAutomationRow, []>(
      'SELECT * FROM mixer_automations ORDER BY id',
    )
    .all()
    .map(toAutomation)
}

export function readMixerAutomation(id: number): MixerAutomation | null {
  const row = getRawDatabase()
    .query<MixerAutomationRow, [number]>(
      'SELECT * FROM mixer_automations WHERE id = ?',
    )
    .get(id)
  return row ? toAutomation(row) : null
}
