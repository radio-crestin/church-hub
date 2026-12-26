import { useTranslation } from 'react-i18next'

import { useOBSScenes } from '~/features/livestream/hooks'
import { useMixingConsole } from '~/features/mixing/hooks/useMixingConsole'
import { useActiveMixerId } from '~/features/mixing/mixers/hooks/useActiveMixerId'
import type { MixerRef } from '../types'
import type { SentenceContext } from '../utils/sentenceContext'

/**
 * How to write about a mixer: with its channels' names when it is the
 * connected one (or no mixer in particular), else by their numbers.
 */
export function useSentences(): (mixer: MixerRef | null) => SentenceContext {
  const { t, i18n } = useTranslation(['automations', 'mixing'])
  const { mix } = useMixingConsole()
  const activeId = useActiveMixerId()
  const { scenes } = useOBSScenes()
  const sceneName = (name: string) =>
    scenes.find((scene) => scene.obsSceneName === name)?.displayName || name
  return (mixer) => ({
    t,
    language: i18n.language,
    sceneName,
    mix: mixer === null || mixer.id === activeId ? mix : undefined,
  })
}
