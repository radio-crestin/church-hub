import { mixerDraftOf } from './mixerDraftOf'
import type { Draft } from './types'
import type { AutomationWhat, TriggerEvent } from '../types'

function presentationWhat(draft: Draft): AutomationWhat | null {
  const { when, act, presentation, event, scenes, startOn } = draft
  if (!presentation) return null
  const which = { scheduleId: presentation.id, title: presentation.title ?? '' }
  if (when === 'time') {
    // Half a time typed is no time yet.
    return startOn.from ? { kind: 'presentationDays', ...which, startOn } : null
  }
  if (when === 'start') return { kind: 'presentationAppStart', ...which }

  const kind = act === 'presentation' ? 'presentationStart' : 'presentationStop'
  const at = (moment: TriggerEvent, sceneName: string | null) =>
    ({
      kind,
      ...which,
      trigger: { event: moment, sceneName },
    }) as const
  if (when === 'stream') return event && at(event, null)
  return scenes[0] ? at('scene_selected', scenes[0]) : null
}

function sceneWhat({
  when,
  event,
  content,
  scene,
}: Draft): AutomationWhat | null {
  if (!scene) return null
  if (when === 'content') {
    return content ? { kind: 'contentScene', content, scene } : null
  }
  return {
    kind: event === 'stream_started' ? 'streamStartScene' : 'streamStopScene',
    scene,
  }
}

/** The automation the editor describes, as the list says it; null until it is complete. */
export function draftWhat(draft: Draft): AutomationWhat | null {
  switch (draft.act) {
    case 'mixer': {
      const mixerDraft = mixerDraftOf(draft)
      return (
        mixerDraft && {
          kind: 'mixer',
          automation: { ...mixerDraft, id: 0, enabled: true, updatedAt: 0 },
          mixer: null,
          songs: draft.songs,
        }
      )
    }
    case 'presentation':
    case 'presentationStop':
      return presentationWhat(draft)
    case 'scene':
      return sceneWhat(draft)
    case null:
      return null
  }
}
