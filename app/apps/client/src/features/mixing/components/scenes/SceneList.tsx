import { Camera, Upload } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { SceneRow } from './SceneRow'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useSceneActions } from '../../hooks/useSceneActions'
import type { SceneKind } from '../../types'
import { sceneName } from '../../utils/sceneName'
import { LoadFailed } from '../LoadFailed'

interface SceneListProps {
  kind: SceneKind
  /** One saved console's backups (Settings › Mixing › Devices). */
  consoleId?: string
  /** It may take one now: the console connected is this one. */
  canTake: boolean
  /** Said above the list in place of its name (a page that names it already). */
  note?: string
  /** Filters by name (the browser's search). */
  query?: string
  testId: string
}

/**
 * Snapshots, or one console's backups: take one, import a .scn file, and
 * each with compare, restore, A/B, download, rename and delete.
 */
export function SceneList({
  kind,
  consoleId,
  canTake,
  note,
  query = '',
  testId,
}: SceneListProps) {
  const { t, i18n } = useTranslation('mixing')
  const { canControl, isConnected } = useMixingConsole()
  const scenes = useMixScenes({ kind, consoleId })
  const actions = useSceneActions()
  const fileRef = useRef<HTMLInputElement>(null)
  const needle = query.trim().toLocaleLowerCase(i18n.language)
  const listed = (scenes.data ?? []).filter((scene) =>
    sceneName(scene, t, i18n.language)
      .toLocaleLowerCase(i18n.language)
      .includes(needle),
  )

  return (
    <section data-testid={testId} className="flex flex-col gap-1">
      <div className="flex items-center gap-1 pl-2">
        {note ? (
          <p className="min-w-0 flex-1 text-xs text-fg-hint">{note}</p>
        ) : (
          <h3 className="min-w-0 flex-1 truncate text-xs text-fg-hint">
            {t(`scenes.title.${kind}`)}
          </h3>
        )}
        {canControl && (
          <>
            <HeaderIconButton
              label={t(`scenes.import.${kind}`)}
              onClick={() => fileRef.current?.click()}
              data-testid={`${testId}-import`}
            >
              <Upload className="h-4 w-4" strokeWidth={1.5} />
            </HeaderIconButton>
            {canTake && (
              <HeaderIconButton
                label={t(`scenes.take.${kind}`)}
                disabled={actions.take.isPending}
                onClick={() => actions.take.mutate({ kind })}
                data-testid={`${testId}-take`}
              >
                <Camera className="h-4 w-4" strokeWidth={1.5} />
              </HeaderIconButton>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".scn,text/plain"
              className="hidden"
              data-testid={`${testId}-file`}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) actions.importFile.mutate({ file, kind, consoleId })
              }}
            />
          </>
        )}
      </div>
      {scenes.isError ? (
        <LoadFailed
          message={t('scenes.loadFailed')}
          onRetry={() => scenes.refetch()}
          testId={`${testId}-failed`}
        />
      ) : listed.length === 0 ? (
        <p className="px-2 text-xs text-fg-hint">
          {scenes.isLoading
            ? t('scenes.loading')
            : needle
              ? t('scenes.noMatch')
              : t(`scenes.empty.${kind}`)}
        </p>
      ) : (
        <ul aria-label={t(`scenes.title.${kind}`)}>
          {listed.map((scene) => (
            <SceneRow
              key={scene.id}
              scene={scene}
              canControl={canControl}
              isConnected={isConnected}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
