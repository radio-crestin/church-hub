import {
  deriveContentEvents,
  type PresentationSnapshot,
} from './deriveContentEvents'
import { emitLiveEvent } from './liveEventBus'
import { toLiveContent } from './toLiveContent'
import {
  onOBSSceneBroadcast,
  onPresentationStateBroadcast,
} from '../../websocket'
import { getPresentationState } from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'

function toSnapshot(state: PresentationState): PresentationSnapshot {
  return {
    content: toLiveContent(state),
    isPresenting: state.isPresenting,
    isHidden: state.isHidden,
  }
}

/**
 * Turns each change of what the screens show, and each OBS scene change,
 * into live events. Returns the function that stops it.
 */
export function startLiveEvents(): () => void {
  let last = toSnapshot(getPresentationState())
  let lastScene: string | null = null

  const stopState = onPresentationStateBroadcast((state) => {
    const next = toSnapshot(state)
    const previous = last
    last = next
    for (const name of deriveContentEvents(previous, next)) {
      const left = name.endsWith('.hidden') || name === 'presentation.cleared'
      emitLiveEvent(name, {
        state,
        ...(left && { data: { previous: previous.content } }),
      })
    }
  })

  const stopScene = onOBSSceneBroadcast((sceneName) => {
    if (sceneName === lastScene) return
    const previousScene = lastScene
    lastScene = sceneName
    emitLiveEvent('obs.scene_changed', {
      data: { scene: sceneName, previousScene },
    })
  })

  return () => {
    stopState()
    stopScene()
  }
}
