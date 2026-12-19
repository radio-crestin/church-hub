import { ListChecks, Pencil, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { keptSections } from './snapshotScope'
import type { ConsoleSnapshotSlot } from './types'

interface SnapshotSlotRowProps {
  slot: ConsoleSnapshotSlot
  /** The slot the console loaded last. */
  isLast: boolean
  canControl: boolean
  /** Loading rewrites the console's routing and settings too: `mixing.setup`. */
  canLoad: boolean
  /** A load runs: this slot's (`'this'`), another's (`'other'`), or none. */
  loading: 'this' | 'other' | null
  onLoad: () => void
  onSave: () => void
  onRename: (name: string) => void
  /** Opens what loading it recalls. */
  onScope: () => void
  onDelete: () => void
}

/** A saved slot: its number, name and what it recalls; Load, and Save here, Rename, Recall scope and Delete in its menu. */
export function SnapshotSlotRow({
  slot,
  isLast,
  canControl,
  canLoad,
  loading,
  onLoad,
  onSave,
  onRename,
  onScope,
  onDelete,
}: SnapshotSlotRowProps) {
  const { t } = useTranslation('mixing')
  const [draft, setDraft] = useState<string | null>(null)
  const testId = `mixing-console-snapshot-${slot.slot}`
  const kept = keptSections(slot.scope)

  const commit = () => {
    const next = draft?.trim()
    if (next && next !== slot.name) onRename(next)
    setDraft(null)
  }

  const items: ActionMenuItem[] = [
    {
      id: 'save',
      label: t('routingFx.snapshots.saveHere'),
      description: t('routingFx.snapshots.saveHereHint'),
      icon: <Save className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: onSave,
      testId: `${testId}-save`,
    },
    {
      id: 'rename',
      label: t('routingFx.snapshots.rename'),
      icon: <Pencil className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => setDraft(slot.name),
      testId: `${testId}-rename`,
    },
    {
      id: 'scope',
      label: t('routingFx.snapshots.scope.open'),
      description: t('routingFx.snapshots.scope.openHint'),
      icon: <ListChecks className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: onScope,
      testId: `${testId}-scope`,
    },
    {
      id: 'delete',
      label: t('routingFx.snapshots.delete'),
      icon: <Trash2 className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: onDelete,
      testId: `${testId}-delete`,
    },
  ]

  return (
    <li
      data-testid={testId}
      data-last={isLast || undefined}
      className="flex min-h-12 items-center gap-3 px-3 py-1.5 max-md:min-h-14"
    >
      <span className="w-6 shrink-0 text-right text-xs tabular-nums text-fg-hint">
        {slot.slot}
      </span>
      {draft === null ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm text-fg">{slot.name}</span>
          <span className="truncate text-xs text-fg-hint">
            {[
              isLast ? t('routingFx.snapshots.loadedLast') : null,
              kept === null
                ? null
                : kept === 0
                  ? t('routingFx.snapshots.recallsAll')
                  : t('routingFx.snapshots.keepsSafe', { count: kept }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ) : (
        <input
          autoFocus
          aria-label={t('routingFx.snapshots.nameLabel')}
          value={draft}
          maxLength={31}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape') setDraft(null)
          }}
          data-testid={`${testId}-name`}
          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-field px-2 text-sm text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
        />
      )}
      {canLoad && (
        <Button
          variant="secondary"
          size="sm"
          className="max-md:h-11"
          onClick={onLoad}
          disabled={loading !== null}
          data-testid={`${testId}-load`}
        >
          {loading === 'this'
            ? t('routingFx.snapshots.loading')
            : t('routingFx.snapshots.load')}
        </Button>
      )}
      {canControl && (
        <ActionMenu
          items={items}
          label={t('routingFx.snapshots.more', { name: slot.name })}
          size="compact"
          testId={`${testId}-menu`}
        />
      )}
    </li>
  )
}
