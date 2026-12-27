import type { Draft } from './types'
import type { MixerDraft, MixerTrigger } from '../types'

function triggerOf({ when, scenes, songs }: Draft): MixerTrigger | null {
  if (when === 'always') return { kind: 'always' }
  if (when === 'scene' && scenes.length > 0) return { kind: 'scene', scenes }
  if (when === 'song' && songs.length > 0) {
    return { kind: 'song', songIds: songs.map(({ id }) => id) }
  }
  return null
}

/** The mixer automation the editor describes; null until it says when and what. */
export function mixerDraftOf(draft: Draft): MixerDraft | null {
  const trigger = triggerOf(draft)
  const { act, mixer, values, atEnd } = draft
  if (act !== 'mixer' || !trigger || values.length === 0) return null
  // The normal mix has no end to go back at.
  return {
    trigger,
    mixer,
    values,
    atEnd: trigger.kind === 'always' ? 'restore' : atEnd,
  }
}
