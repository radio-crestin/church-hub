import { useAutomationMutation } from './useAutomationMutation'
import { draftWhat } from '../draft/draftWhat'
import { mixerDraftOf } from '../draft/mixerDraftOf'
import type { Draft } from '../draft/types'
import { saveMixerAutomation } from '../service/saveMixerAutomation'
import { type SettingWhat, saveSetting } from '../service/saveSetting'

interface SaveInput {
  /** The mixer automation being changed; null for a new one. */
  id: number | null
  draft: Draft
  enabled: boolean
}

async function save({ id, draft, enabled }: SaveInput): Promise<void> {
  const mixerDraft = mixerDraftOf(draft)
  if (mixerDraft) {
    await saveMixerAutomation(id, { ...mixerDraft, enabled })
    return
  }
  const what = draftWhat(draft)
  if (!what) throw new Error('Saved before it says when and what')
  await saveSetting(what as SettingWhat, enabled)
}

/** Saves what the editor describes: a mixer automation, or the setting of Church Hub it is. */
export const useSaveDraft = () => useAutomationMutation(save)
