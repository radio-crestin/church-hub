import { Clapperboard } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page'
import { LivestreamGuideButton } from './guide/LivestreamGuideButton'
import { SceneCard } from './SceneCard'
import { useOBSScenes } from '../hooks'

export function SceneGrid() {
  const { t } = useTranslation('livestream')
  const { scenes, isLoading, switchScene } = useOBSScenes()

  const visibleScenes = scenes.filter((s) => s.isVisible)

  if (!isLoading && visibleScenes.length === 0) {
    return (
      <EmptyState
        icon={Clapperboard}
        title={t('scenes.noScenes')}
        action={<LivestreamGuideButton variant="primary" />}
        panel
        testId="livestream-scenes"
      />
    )
  }

  return (
    <div
      aria-busy={isLoading}
      className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-panel p-4 md:grid-cols-3 lg:grid-cols-4"
      data-testid={isLoading ? undefined : 'livestream-scenes'}
    >
      {isLoading
        ? [1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-lg bg-field" />
          ))
        : visibleScenes.map((scene) => (
            <SceneCard key={scene.id} scene={scene} onSwitch={switchScene} />
          ))}
    </div>
  )
}
