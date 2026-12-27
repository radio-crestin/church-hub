import { automationsRequest } from './automationsRequest'
import type { MixerAutomation, MixerDraft } from '../types'

/** Saves a mixer automation: a new one without an id. */
export const saveMixerAutomation = (
  id: number | null,
  draft: MixerDraft & { enabled: boolean },
) =>
  id === null
    ? automationsRequest<MixerAutomation>('/mixer', draft)
    : automationsRequest<MixerAutomation>(`/mixer/${id}`, draft, 'PUT')
