import { Archive, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, HeaderIconButton } from '~/ui/button'
import { useMixScenes } from '../../hooks/useMixScenes'
import type { ConnectionState, SavedConsole } from '../../types'
import { SceneList } from '../scenes/SceneList'

interface SavedConsoleRowProps {
  saved: SavedConsole
  /** The connection's state when this is the chosen console; null otherwise. */
  state: ConnectionState | null
  canSetup: boolean
  isBusy: boolean
  onConnect: () => void
  onRename: (name: string) => void
  onForget: () => void
  /** Opens the Changes view, where a backup's comparison shows. */
  onShowComparison: () => void
}

/** A saved console: its name and address, Connect, Rename and Forget, and its backups (made on each connect and on demand). */
export function SavedConsoleRow({
  saved,
  state,
  canSetup,
  isBusy,
  onConnect,
  onRename,
  onForget,
  onShowComparison,
}: SavedConsoleRowProps) {
  const { t } = useTranslation('mixing')
  const [draft, setDraft] = useState<string | null>(null)
  const [showBackups, setShowBackups] = useState(false)
  const backups = useMixScenes({ kind: 'backup', consoleId: saved.id })
  const backupCount = backups.data?.length ?? 0
  const address =
    saved.kind === 'practice'
      ? t('setup.consoles.practiceAddress')
      : `${t(`setup.consoles.kind.${saved.kind}`)} · ${saved.host}:${saved.port}`

  const commit = () => {
    const name = draft?.trim()
    if (name && name !== saved.name) onRename(name)
    setDraft(null)
  }

  return (
    <li
      data-testid={`mixing-saved-console-${saved.id}`}
      data-active={saved.active}
      className="border-b border-line py-1 last:border-b-0"
    >
      <div className="flex min-h-12 items-center gap-2">
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${state === 'connected' ? 'bg-ok' : saved.active ? 'bg-fg-hint' : 'bg-transparent'}`}
        />
        <div className="min-w-0 flex-1">
          {draft === null ? (
            <p className="truncate text-sm font-medium text-fg">{saved.name}</p>
          ) : (
            <input
              autoFocus
              aria-label={t('setup.consoles.nameLabel')}
              value={draft}
              maxLength={60}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit()
                if (event.key === 'Escape') setDraft(null)
              }}
              data-testid={`mixing-saved-console-${saved.id}-name`}
              className="h-8 w-full rounded-lg border border-line bg-field px-2 text-sm text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
            />
          )}
          <p className="truncate text-xs tabular-nums text-fg-hint">
            {address}
            {state && ` · ${t(`state.${state}`)}`}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showBackups}
          onClick={() => setShowBackups(!showBackups)}
          data-testid={`mixing-saved-console-${saved.id}-backups`}
          className="max-md:h-11"
        >
          <Archive strokeWidth={1.5} className="h-4 w-4" aria-hidden="true" />
          <span className="max-md:sr-only">
            {t('scenes.backupsCount', { count: backupCount })}
          </span>
          <span aria-hidden="true" className="tabular-nums md:hidden">
            {backupCount}
          </span>
        </Button>
        {canSetup && (
          <>
            {!saved.active && (
              <Button
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={onConnect}
                data-testid={`mixing-saved-console-${saved.id}-connect`}
                className="max-md:h-11"
              >
                {t('setup.connect')}
              </Button>
            )}
            <HeaderIconButton
              label={t('setup.consoles.rename', { name: saved.name })}
              disabled={isBusy}
              onClick={() => setDraft(saved.name)}
              data-testid={`mixing-saved-console-${saved.id}-rename`}
            >
              <Pencil strokeWidth={1.5} className="h-4 w-4" />
            </HeaderIconButton>
            <HeaderIconButton
              label={t('setup.consoles.forgetLabel', { name: saved.name })}
              disabled={isBusy}
              onClick={onForget}
              data-testid={`mixing-saved-console-${saved.id}-forget`}
            >
              <Trash2 strokeWidth={1.5} className="h-4 w-4" />
            </HeaderIconButton>
          </>
        )}
      </div>
      {showBackups && (
        <div className="pb-2 pl-4">
          <SceneList
            kind="backup"
            consoleId={saved.id}
            canTake={saved.active && state === 'connected'}
            onShowComparison={onShowComparison}
            testId={`mixing-saved-console-${saved.id}-backup-list`}
          />
        </div>
      )}
    </li>
  )
}
