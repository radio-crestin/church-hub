import { followBaseline } from './followBaseline'
import { followedValues } from './followedValues'
import { followService } from './followService'
import { mixesChanged } from './mixesChanged'
import { updateServiceMoment } from './serviceMoment'
import { songOnScreen } from './songOnScreen'
import { onPresentationStateBroadcast } from '../../../websocket'
import { getPresentationState } from '../../presentation/presentation-state'
import type { PresentationState } from '../../presentation/types'
import { getSongById } from '../../songs/songs'
import { followBroadcastScene } from '../broadcast/follow/sceneFollow'
import { onMixingEvent } from '../mixingEvents'

function followScreens(state: PresentationState): void {
  const songId = songOnScreen(state)
  if (!updateServiceMoment({ songId })) return
  const title = songId === null ? null : getSongById(songId)?.title
  mixesChanged(title ? `Song: ${title}` : 'Song off the screen')
}

/** The OBS scene on air changed (in OBS, or switched from Church Hub). */
export function followObsScene(sceneName: string): void {
  followBroadcastScene(sceneName)
  if (!updateServiceMoment({ obsScene: sceneName })) return
  mixesChanged(`OBS scene: ${sceneName}`)
}

/**
 * At start-up: the mix follows what the screens show and, when the mixer
 * connects again, catches up with it. A new slide of the same song changes
 * nothing; another song, or none, does.
 */
export function startFollowing(): void {
  updateServiceMoment({ songId: songOnScreen(getPresentationState()) })
  onPresentationStateBroadcast(followScreens)
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    if (event.status.state === 'connected') {
      void followService('The mixer connected')
    } else if (event.status.state === 'disconnected') {
      followBaseline.clear()
      followedValues.clear()
    }
  })
}
