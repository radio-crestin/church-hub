import { Camera } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { GoBackButton } from './GoBackButton'
import { LogRow } from './LogRow'
import { useSceneActions } from '../../hooks/useSceneActions'
import type { MixScene } from '../../types'

interface SnapshotRowProps {
  scene: MixScene
  /** The mixer answers and this person may change it. */
  canGoBack: boolean
}

/** A snapshot in the change log, and the way back to it: its sound as one change, with Undo. */
export function SnapshotRow({ scene, canGoBack }: SnapshotRowProps) {
  const { t } = useTranslation('mixing')
  const { restore } = useSceneActions()
  const name = scene.name || t('changes.snapshot')
  return (
    <li
      data-testid={`mixing-log-snapshot-${scene.id}`}
      className="border-b border-line last:border-b-0"
    >
      <LogRow
        at={scene.createdAt}
        icon={Camera}
        action={
          canGoBack && (
            <GoBackButton
              name={name}
              disabled={restore.isPending}
              onClick={() => restore.mutate({ scene })}
            />
          )
        }
      >
        {name}
      </LogRow>
    </li>
  )
}
