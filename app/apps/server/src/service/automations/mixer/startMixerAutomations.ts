import { followMixers } from './followMixers'
import { updateServiceMoment } from './serviceMoment'
import { songOnScreen } from './songOnScreen'
import { forgetConsoles } from './step/mixerMemory'
import { onPresentationStateBroadcast } from '../../../websocket'
import { followBroadcastScene } from '../../mixing/broadcast/follow/sceneFollow'
import { onMixingEvent } from '../../mixing/mixingEvents'
import { getPresentationState } from '../../presentation/presentation-state'
import type { PresentationState } from '../../presentation/types'
import { getSongById } from '../../songs/songs'
import { automationsChanged } from '../automationsChanged'

function followScreens(state: PresentationState): void {
  const songId = songOnScreen(state)
  if (!updateServiceMoment({ songId })) return
  automationsChanged()
  const title = songId === null ? null : getSongById(songId)?.title
  void followMixers(title ? { kind: 'song', title } : { kind: 'songEnded' })
}

/** The OBS scene on air changed (in OBS, or switched from Church Hub). */
export function followObsScene(scene: string): void {
  followBroadcastScene(scene)
  if (!updateServiceMoment({ obsScene: scene })) return
  automationsChanged()
  void followMixers({ kind: 'scene', scene })
}

/**
 * At start-up: the mixers' automations follow what the screens show and,
 * when the mixer connects again, catch up with it. A new slide of the same
 * song changes nothing; another song, or none, does.
 */
export function startMixerAutomations(): void {
  updateServiceMoment({ songId: songOnScreen(getPresentationState()) })
  onPresentationStateBroadcast(followScreens)
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    if (event.status.state === 'connected') {
      void followMixers({ kind: 'mixerConnected' })
    } else if (event.status.state === 'disconnected') {
      forgetConsoles()
    }
  })
}
