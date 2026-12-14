import { contentOnScreen } from './contentOnScreen'
import { followBaseline } from './followBaseline'
import { followService } from './followService'
import { mixesChanged } from './mixesChanged'
import { updateServiceMoment } from './serviceMoment'
import { onPresentationStateBroadcast } from '../../../websocket'
import { getPresentationState } from '../../presentation/presentation-state'
import type { PresentationState } from '../../presentation/types'
import { onMixingEvent } from '../mixingEvents'

function followScreens(state: PresentationState): void {
  const { content, songId } = contentOnScreen(state)
  if (!updateServiceMoment({ content, songId })) return
  mixesChanged(
    songId === null ? `On screen: ${content ?? 'nothing'}` : `Song ${songId}`,
  )
}

/** The OBS scene on air changed (in OBS, or switched from Church Hub). */
export function followObsScene(sceneName: string): void {
  if (!updateServiceMoment({ obsScene: sceneName })) return
  mixesChanged(`OBS scene: ${sceneName}`)
}

/**
 * At start-up: the mix follows what the screens show and, when the mixer
 * connects again, catches up with it. A new slide of the same song changes
 * nothing; another kind of content, another song or none does.
 */
export function startFollowing(): void {
  updateServiceMoment(contentOnScreen(getPresentationState()))
  onPresentationStateBroadcast(followScreens)
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    if (event.status.state === 'connected') {
      void followService('The mixer connected')
    } else if (event.status.state === 'disconnected') {
      followBaseline.clear()
    }
  })
}
