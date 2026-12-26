import { readInterruptedState } from './interruptedRow'
import type { InterruptedState } from './types'
import { replacePresentationState } from '../presentation/replacePresentationState'
import type { PresentationState, TemporaryContent } from '../presentation/types'
import { songAsSaved } from '../presented-song/songAsSaved'

/**
 * A video plays from its start: the time since the crash is no part of it. A
 * song has the words the library has by now.
 */
function restarted(content: InterruptedState['temporaryContent']) {
  if (content.type === 'song') {
    return { ...content, data: songAsSaved(content.data) ?? content.data }
  }
  if (content.type !== 'video') return content
  return {
    ...content,
    data: { ...content.data, startedAt: Date.now() },
  } satisfies TemporaryContent
}

/**
 * Puts the interrupted slide back on the screens where it was, shown
 * even if it was hidden. It was already presented once: no song is counted
 * and no step's music starts. Null when none waits.
 */
export function resumeInterruptedSlide(): PresentationState | null {
  const state = readInterruptedState()
  if (!state) return null
  return replacePresentationState({
    ...state,
    temporaryContent: restarted(state.temporaryContent),
    isPresenting: true,
    isHidden: false,
  })
}
