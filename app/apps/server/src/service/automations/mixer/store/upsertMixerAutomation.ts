import { readMixerAutomation } from './readMixerAutomations'
import { getRawDatabase } from '../../../../db'
import type {
  MixerAutomation,
  MixerAutomationInput,
  MixerTrigger,
} from '../../types'

function triggerKeys(trigger: MixerTrigger): (string | number)[] {
  switch (trigger.kind) {
    case 'always':
      return []
    case 'scene':
      return trigger.scenes
    case 'song':
      return trigger.songIds
  }
}

/** Saves a mixer automation: a new one without an id, else the one it names. */
export function upsertMixerAutomation(
  input: MixerAutomationInput,
  id: number | null,
): MixerAutomation {
  const now = Date.now()
  const saved = getRawDatabase()
    .query<{ id: number }, (string | number | null)[]>(
      `INSERT INTO mixer_automations
        (id, trigger_kind, trigger_keys, mixer_kind, mixer_id, mix_values, at_end, is_enabled, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET
          trigger_kind = excluded.trigger_kind, trigger_keys = excluded.trigger_keys,
          mixer_kind = excluded.mixer_kind, mixer_id = excluded.mixer_id,
          mix_values = excluded.mix_values, at_end = excluded.at_end,
          is_enabled = excluded.is_enabled, updated_at = excluded.updated_at
        RETURNING id`,
    )
    .get(
      id,
      input.trigger.kind,
      JSON.stringify(triggerKeys(input.trigger)),
      input.mixer?.kind ?? null,
      input.mixer?.id ?? null,
      JSON.stringify(input.values),
      input.atEnd,
      input.enabled ? 1 : 0,
      now,
      now,
    )
  const automation = saved && readMixerAutomation(saved.id)
  if (!automation) throw new Error('Saving a mixer automation failed')
  return automation
}
