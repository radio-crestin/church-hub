import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ParamName } from './ParamName'
import { broadcastChangeText } from '../../broadcast/utils/broadcastChangeText'
import { useFxParamInfo } from '../../hooks/useFxParamInfo'
import { useHostFxChangeText } from '../../hostfx/hooks/useHostFxChangeText'
import type { MixChange, MixState } from '../../types'
import { consoleValueText } from '../../utils/consoleValueText'
import { formatParamNumber } from '../../utils/formatParamNumber'
import { isUndoable } from '../../utils/isUndoable'
import { mixValueText } from '../../utils/mixValueText'
import { targetLabel } from '../../utils/targetLabel'

interface ChangeRowProps {
  change: MixChange
  /** How many settings its new effect reset (an effect type change): undone with it. */
  resets?: number
  mix: MixState | undefined
  canUndo: boolean
  /** It sets the selected strip: shown with the selection's grey fill. */
  selected?: boolean
  /** Selects the change's strip (the Changes view); the row is plain text without it. */
  onSelect?: () => void
  onUndo: () => void
}

/** One change: what it set, before → after, and Undo, or why it wasn't made. */
export function ChangeRow({
  change,
  resets = 0,
  mix,
  canUndo,
  selected,
  onSelect,
  onUndo,
}: ChangeRowProps) {
  const { t } = useTranslation('mixing')
  const { target, param } = change.change
  const asked = change.status === 'skipped' ? change.change.value : change.after
  // Host FX and the broadcast mix on the virtual mixer: named by their own parameters.
  const hostFx =
    useHostFxChangeText(change, asked) ??
    (target.kind === 'broadcast'
      ? broadcastChangeText(param, change.before, asked, t)
      : null)
  // A console effect's setting is named and measured by the effect in its slot.
  const fx = useFxParamInfo(target, param)
  const valueText = (value: MixChange['after']) =>
    fx && typeof value === 'number' && fx.type.kind !== 'enum'
      ? formatParamNumber(value, fx.unit)
      : (consoleValueText(param, value, mix, t) ??
        mixValueText(param, value, t))
  const details = (
    <>
      <p className="truncate text-sm text-fg">
        {targetLabel(target, mix, t)}
        <span className="text-fg-hint">
          {' · '}
          {hostFx?.param ?? <ParamName target={target} param={param} />}
        </span>
      </p>
      <p className="text-xs tabular-nums text-fg-label">
        {hostFx?.before ?? valueText(change.before)} →{' '}
        {hostFx?.after ?? valueText(asked)}
        {resets > 0 && (
          <span className="text-fg-hint">
            {' · '}
            {t('changes.settingsReset', { count: resets })}
          </span>
        )}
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
    </>
  )

  return (
    <li
      data-testid={`mixing-change-${change.id}`}
      data-selected={selected || undefined}
      className={`-mx-1 flex min-h-10 items-center gap-2 rounded-md px-1 py-1 max-md:min-h-11 ${selected ? 'bg-selected' : ''}`}
    >
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          data-testid={`mixing-change-${change.id}-select`}
          className="-my-1 min-w-0 flex-1 self-stretch rounded-md py-1 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          {details}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{details}</div>
      )}
      {canUndo && isUndoable(change) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onUndo}
          aria-label={t('changes.undoLabel', {
            name: targetLabel(target, mix, t),
          })}
          data-testid={`mixing-change-${change.id}-undo`}
          className="max-md:h-11"
        >
          {t('changes.undo')}
        </Button>
      )}
    </li>
  )
}
