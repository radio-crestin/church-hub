import {
  getOBSScenes,
  updateOBSScene,
  updateYouTubeConfig,
} from '~/features/livestream/service'
import type { ContentType } from '~/features/livestream/types'
import type { AutomationWhat } from '../types'

/** The kinds the short forms save on the livestream's settings. */
export type SceneWhat = Extract<
  AutomationWhat,
  { kind: 'contentScene' | 'streamStartScene' | 'streamStopScene' }
>

/** The scene for a kind of content: only the chosen one keeps it, as only one can be shown. */
async function saveContentScene(content: ContentType, scene: string) {
  for (const { id, obsSceneName, contentTypes } of await getOBSScenes()) {
    if (id === undefined) continue
    const others = contentTypes.filter((type) => type !== content)
    const wanted = obsSceneName === scene ? [...others, content] : others
    if (wanted.length !== contentTypes.length) {
      await updateOBSScene(id, { contentTypes: wanted })
    }
  }
}

/** Saves which scene comes on by itself, where the livestream's settings keep it. */
export async function saveSceneAutomation(what: SceneWhat) {
  switch (what.kind) {
    case 'contentScene':
      return saveContentScene(what.content as ContentType, what.scene)
    case 'streamStartScene':
      return updateYouTubeConfig({ startSceneName: what.scene })
    case 'streamStopScene':
      return updateYouTubeConfig({ stopSceneName: what.scene })
  }
}
