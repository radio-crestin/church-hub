import { savedSource } from './savedSource'
import { getSetting } from '../../../../settings'
import type { ObsSoundSaved } from '../types'

/** Whose sound OBS plays on this computer (app_settings, never synced). */
export const OBS_SOUND_KEY = 'obs_sound'

export function readObsSound(): ObsSoundSaved {
  const value = getSetting('app_settings', OBS_SOUND_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<ObsSoundSaved>) : {}
  const { before } = saved
  return {
    source: savedSource(saved.source),
    hidden: saved.hidden ?? [],
    muted: (saved.muted ?? []).map((input) => ({
      ...input,
      for: savedSource(input.for),
    })),
    waiting: savedSource(saved.waiting),
    waitingMixer: saved.waitingMixer ?? null,
    chosen: saved.chosen ?? false,
    // Up to v0.1.119: why AI Mixing's source, a choice then, couldn't be heard.
    failed:
      saved.failed?.key === 'obsSound.noAiMixing'
        ? null
        : (saved.failed ?? null),
    before: before ? { ...before, source: savedSource(before.source) } : null,
  }
}
