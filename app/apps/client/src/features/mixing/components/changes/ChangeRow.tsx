import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { MixChange, MixState } from '../../types'
import { isUndoable } from '../../utils/isUndoable'
import { mixValueText } from '../../utils/mixValueText'
import { settingLabel } from '../../utils/settingLabel'
import { targetLabel } from '../../utils/targetLabel'

interface ChangeRowProps {
  change: MixChange
  mix: MixState | undefined
  canUndo: boolean
  onUndo: () => void
}

/** One change: what it set, before → after, and Undo, or why it wasn't made. */
export function ChangeRow({ change, mix, canUndo, onUndo }: ChangeRowProps) {
  const { t } = useTranslation('mixing')
  const { target, param } = change.change
  const asked = change.status === 'skipped' ? change.change.value : change.after

  return (
    <li
      data-testid={`mixing-change-${change.id}`}
      className="flex min-h-10 items-center gap-2 py-1"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg">
          {targetLabel(target, mix, t)}
          <span className="text-fg-hint">
            {' · '}
            {settingLabel(change.change, undefined, t)}
          </span>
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
