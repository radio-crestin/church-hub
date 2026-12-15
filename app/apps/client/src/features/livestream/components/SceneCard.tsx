import { useTranslation } from 'react-i18next'

import { KeyboardShortcutBadge } from '~/ui/kbd'
import type { OBSScene } from '../types'

interface SceneCardProps {
  scene: OBSScene
  onSwitch: (sceneName: string) => void
}

export function SceneCard({ scene, onSwitch }: SceneCardProps) {
  const { t } = useTranslation('livestream')

  return (
    <button
      type="button"
      aria-pressed={scene.isCurrent}
      className={`relative w-full cursor-pointer rounded-lg p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
        scene.isCurrent
          ? 'bg-live-tint ring-1 ring-inset ring-live'
          : 'bg-field hover:bg-hover'
      }`}
      onClick={() => onSwitch(scene.obsSceneName)}
      data-testid="livestream-scene"
    >
      {scene.isCurrent && (
        <div className="absolute -top-2 -right-2 rounded-md bg-live-fill px-1.5 py-0.5 text-[11px] font-semibold text-white">
          {t('scenes.current')}
        </div>
      )}

      <div>
        <span className="block text-sm font-medium text-fg">
          {scene.displayName}
        </span>
        {scene.shortcuts && scene.shortcuts.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {scene.shortcuts.map((shortcut) => (
              <KeyboardShortcutBadge key={shortcut} shortcut={shortcut} />
            ))}
          </div>
        )}
      </div>
    </button>
  )
}
