import { usePresentationContent } from './usePresentationContent'
import { getNextVerse } from '../../bible/service/bible'
import { useOBSScenes } from '../../livestream/hooks'
import type {
  PresentationState,
  ScreenWithConfigs,
  TemporaryContent,
} from '../types'

interface UseScreenContentOptions {
  screen: ScreenWithConfigs | null | undefined
  /** See usePresentationContent */
  previewContent?: TemporaryContent | null
  /** See usePresentationContent */
  state?: PresentationState
  /** See usePresentationContent */
  ownChords?: boolean
}

/**
 * What a screen shows now. The projection and every live preview of it read
 * it here, so a preview can't miss what the projection draws: the OBS
 * scene's template, the next slide or verse.
 */
export function useScreenContent(options: UseScreenContentOptions) {
  const { currentScene } = useOBSScenes()
  return usePresentationContent({
    ...options,
    obsSceneName: currentScene?.obsSceneName,
    getNextVerse,
  })
}
