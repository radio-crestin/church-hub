import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { MixChange, MixState } from '../../types'
import { isUndoable } from '../../utils/isUndoable'
import { mixValueText } from '../../utils/mixValueText'
import { paramLabel } from '../../utils/paramLabel'
import { targetLabel } from '../../utils/targetLabel'

interface ChangeRowProps {
  change: MixChange
  mix: MixState | undefined
  canUndo: boolean
  /** It sets the selected strip: shown with the selection's grey fill. */
  selected?: boolean
  onUndo: () => void
}

/** One change: what it set, before → after, and Undo, or why it wasn't made. */
export function ChangeRow({
  change,
  mix,
  canUndo,
  selected,
  onUndo,
}: ChangeRowProps) {
  const { t } = useTranslation('mixing')
  const { target, param } = change.change
  const asked = change.status === 'skipped' ? change.change.value : change.after

  return (
    <li
      data-testid={`mixing-change-${change.id}`}
      data-selected={selected || undefined}
      className={`-mx-1 flex min-h-10 items-center gap-2 rounded-md px-1 py-1 ${selected ? 'bg-selected' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg">
          {targetLabel(target, mix, t)}
          <span className="text-fg-hint"> · {paramLabel(param, t)}</span>
        </p>
        <p className="text-xs tabular-nums text-fg-label">
          {mixValueText(param, change.before, t)} →{' '}
          {mixValueText(param, asked, t)}
          {change.skipReason && (
            <span className="text-fg-hint">
              {' · '}
              {t(`changes.skipped.${change.skipReason}`)}
            </span>
          )}
          {change.undoneBy !== null && (
            <span className="text-fg-hint"> · {t('changes.undoneTag')}</span>
          )}
        </p>
      </div>
      {canUndo && isUndoable(change) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onUndo}
          aria-label={t('changes.undoLabel', {
            name: targetLabel(target, mix, t),
          })}
          data-testid={`mixing-change-${change.id}-undo`}
        >
          {t('changes.undo')}
        </Button>
      )}
    </li>
  )
}
