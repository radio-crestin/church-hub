import { contentSceneKey } from './contentSceneKey'
import { switchHere } from './switchHere'
import { CONTENT_TYPES } from '../../livestream/obs/content-types'
import {
  getSceneAutomationState,
  setSceneAutomationEnabled,
} from '../../livestream/obs/scene-automation'
import { readSwitchedOff } from '../gate/switchedOff'
import type { AutomationDraft, AutomationProvider } from '../list/types'
import { readSceneRows } from '../problems/readSceneRows'

const contentsWithScene = () => [
  ...new Set(readSceneRows().flatMap((scene) => scene.contentTypes)),
]

/**
 * The OBS scene each kind of content switches to. Two scenes for the same
 * kind contradict each other: the first in the list is the one used. The API
 * can turn all of them off at once (`scene-automation`): they are all off
 * then, and turning one on turns on only that one.
 */
export const contentSceneProvider: AutomationProvider = {
  kind: 'contentScene',
  type: 'scenes',
  view: ['settings.view', 'livestream.use'],
  change: 'settings.edit',
  list: () => {
    const off = readSwitchedOff()
    const scenes = readSceneRows()
    const { isEnabled } = getSceneAutomationState()
    return contentsWithScene().map((content): AutomationDraft => {
      const [used, ...others] = scenes.filter((scene) =>
        scene.contentTypes.includes(content),
      )
      const key = contentSceneKey(content)
      return {
        key,
        what: { kind: 'contentScene', content, scene: used?.name ?? '' },
        enabled: isEnabled && !off.has(key),
        problems:
          others.length > 0
            ? [
                {
                  kind: 'otherScenes',
                  scenes: others.map((scene) => scene.name),
                },
              ]
            : [],
      }
    })
  },
  mayComeLater: (key) =>
    CONTENT_TYPES.some((content) => contentSceneKey(content) === key),
  setEnabled: (key, enabled) => {
    if (enabled && !getSceneAutomationState().isEnabled) {
      for (const content of contentsWithScene()) {
        switchHere(contentSceneKey(content), false)
      }
      setSceneAutomationEnabled(true)
    }
    switchHere(key, enabled)
  },
}
