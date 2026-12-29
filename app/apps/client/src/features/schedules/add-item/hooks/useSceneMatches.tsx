import { Camera } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useOBSScenes } from '~/features/livestream/hooks/useOBSScenes'
import type { AddItemMatch } from '../types'
import { matchesWords } from '../utils/matchesWords'

/** The OBS scenes with what is typed in their name. */
export function useSceneMatches(
  typed: string,
  isOffered: boolean,
): AddItemMatch[] {
  const { t } = useTranslation('common')
  const { scenes } = useOBSScenes(true)
  if (!isOffered) return []
  return scenes
    .filter(({ displayName }) => matchesWords(typed, displayName))
    .map(({ displayName, obsSceneName }) => ({
      key: `scene-${obsSceneName}`,
      icon: Camera,
      title: displayName,
      adds: { slideType: 'scene', obsSceneName },
      preview: (
        <p className="text-sm text-fg-label">{t('addMenu.scenePreview')}</p>
      ),
    }))
}
