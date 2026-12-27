import { STREAM_START_SCENE, STREAM_STOP_SCENE } from './streamSceneKeys'
import { switchHere } from './switchHere'
import { getYouTubeConfig } from '../../livestream/youtube/config'
import { readSwitchedOff } from '../gate/switchedOff'
import type { AutomationDraft, AutomationProvider } from '../list/types'
import { knownScenes } from '../problems/knownScenes'
import { lostScenes } from '../problems/lostScenes'

/** The OBS scenes a livestream starts and ends with. */
export const streamSceneProvider: AutomationProvider = {
  kind: 'streamScene',
  type: 'scenes',
  view: ['settings.view', 'livestream.use'],
  change: 'settings.edit',
  list: async () => {
    const { startSceneName, stopSceneName } = await getYouTubeConfig()
    const off = readSwitchedOff()
    const known = await knownScenes()
    const draft = (
      key: string,
      kind: 'streamStartScene' | 'streamStopScene',
      scene: string | null | undefined,
    ): AutomationDraft[] =>
      scene
        ? [
            {
              key,
              what: { kind, scene },
              enabled: !off.has(key),
              problems: lostScenes([scene], known),
            },
          ]
        : []
    return [
      ...draft(STREAM_START_SCENE, 'streamStartScene', startSceneName),
      ...draft(STREAM_STOP_SCENE, 'streamStopScene', stopSceneName),
    ]
  },
  mayComeLater: (key) => [STREAM_START_SCENE, STREAM_STOP_SCENE].includes(key),
  setEnabled: switchHere,
}
