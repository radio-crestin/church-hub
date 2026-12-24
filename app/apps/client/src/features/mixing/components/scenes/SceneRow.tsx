import {
  ArrowLeftRight,
  Download,
  GitCompare,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { useMixComparison } from '../../hooks/useMixComparison'
import { useOpenChangesPane } from '../../hooks/useOpenChangesPane'
import { useSceneActions } from '../../hooks/useSceneActions'
import type { MixScene } from '../../types'
import { sceneName } from '../../utils/sceneName'

interface SceneRowProps {
  scene: MixScene
  canControl: boolean
  isConnected: boolean
}

/**
 * A snapshot or backup: its name and when, a tap compares it with what the
 * console holds now; Restore, A/B, Download, Rename and Delete in its menu.
 */
export function SceneRow({ scene, canControl, isConnected }: SceneRowProps) {
  const { t, i18n } = useTranslation('mixing')
  const actions = useSceneActions()
  const { comparison, compare, sceneA, setSceneA } = useMixComparison()
  const openChanges = useOpenChangesPane()
  const [draft, setDraft] = useState<string | null>(null)
  const name = sceneName(scene, t, i18n.language)
  const isOpen =
    comparison?.kind === 'scene' &&
    (comparison.id === scene.id || comparison.against === scene.id)
  const testId = `mixing-scene-${scene.id}`
  const onCompare = () => {
    compare({ kind: 'scene', id: scene.id, against: 'now' })
    openChanges()
  }

  const commit = () => {
    const next = draft?.trim()
    if (next && next !== scene.name) {
      actions.rename.mutate({ id: scene.id, name: next })
    }
    setDraft(null)
  }

  const items: ActionMenuItem[] = [
    ...(isConnected
      ? [
          {
            id: 'compare',
            label: t('scenes.compareNow'),
            icon: <GitCompare className="h-4 w-4" strokeWidth={1.5} />,
            onSelect: onCompare,
            testId: `${testId}-compare`,
          },
        ]
      : []),
    sceneA !== null && sceneA !== scene.id
      ? {
          id: 'compare-a',
          label: t('scenes.compareWithA'),
          icon: <ArrowLeftRight className="h-4 w-4" strokeWidth={1.5} />,
          onSelect: () => {
            compare({ kind: 'scene', id: sceneA, against: scene.id })
            setSceneA(null)
            openChanges()
          },
          testId: `${testId}-compare-a`,
        }
      : {
          id: 'set-a',
          label: t('scenes.setA'),
          description: t('scenes.setAHint'),
          icon: <ArrowLeftRight className="h-4 w-4" strokeWidth={1.5} />,
          onSelect: () => setSceneA(scene.id),
          active: sceneA === scene.id,
          testId: `${testId}-set-a`,
        },
    ...(canControl && isConnected
      ? [
          {
            id: 'restore',
            label: t('scenes.restore'),
            description: t('scenes.restoreHint'),
            icon: <RotateCcw className="h-4 w-4" strokeWidth={1.5} />,
            onSelect: () => actions.restore.mutate({ scene }),
            testId: `${testId}-restore`,
          },
        ]
      : []),
    {
      id: 'download',
      label: t('scenes.download'),
      icon: <Download className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => actions.download.mutate(scene),
      testId: `${testId}-download`,
    },
    ...(canControl
      ? [
          {
            id: 'rename',
            label: t('scenes.rename'),
            icon: <Pencil className="h-4 w-4" strokeWidth={1.5} />,
            onSelect: () => setDraft(scene.name || name),
            testId: `${testId}-rename`,
          },
          {
            id: 'delete',
            label: t('scenes.delete'),
            icon: <Trash2 className="h-4 w-4" strokeWidth={1.5} />,
            onSelect: () => {
              if (isOpen) compare(null)
              actions.remove.mutate(scene)
            },
            testId: `${testId}-delete`,
          },
        ]
      : []),
  ]

  const when = new Intl.DateTimeFormat(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  }).format(scene.createdAt)

  return (
    <li
      data-testid={testId}
      data-open={isOpen || undefined}
      className={`group flex min-h-10 items-center gap-1 rounded-md pr-1 max-md:min-h-11 ${isOpen ? 'bg-selected' : 'hover:bg-hover'}`}
    >
      {draft === null ? (
        <button
          type="button"
          onClick={isConnected ? onCompare : undefined}
          disabled={!isConnected}
          aria-label={t('scenes.compareLabel', { name })}
          data-tooltip={scene.missing > 0 ? t('scenes.partialHint') : undefined}
          data-partial={scene.missing > 0 || undefined}
          className="flex min-h-10 min-w-0 flex-1 flex-col items-start justify-center rounded-md px-2 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-default max-md:min-h-11"
        >
          <span className="w-full truncate text-sm text-fg">
            {name}
            {sceneA === scene.id && <span className="text-fg-hint"> · A</span>}
          </span>
          {scene.name && (
            <span className="w-full truncate text-xs tabular-nums text-fg-hint">
              {when}
            </span>
          )}
          {scene.missing > 0 && (
            <span className="w-full text-xs text-fg-hint">
              {t('scenes.partial')}
            </span>
          )}
        </button>
      ) : (
        <input
          autoFocus
          aria-label={t('scenes.nameLabel')}
          value={draft}
          maxLength={120}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape') setDraft(null)
          }}
          data-testid={`${testId}-name`}
          className="mx-1 h-8 min-w-0 flex-1 rounded-lg border border-line bg-field px-2 text-sm text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
        />
      )}
      <ActionMenu
        items={items}
        label={t('scenes.more', { name })}
        size="compact"
        testId={`${testId}-menu`}
      />
    </li>
  )
}
