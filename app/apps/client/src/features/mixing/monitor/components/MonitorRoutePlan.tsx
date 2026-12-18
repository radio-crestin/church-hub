import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { planText } from '../../utils/planText'
import type { MonitorPlan } from '../types'

interface MonitorRoutePlanProps {
  plan: MonitorPlan
  applying: boolean
  onApply: () => void
  onCancel: () => void
}

/** What routing a mix to USB would change, shown before anything is written; Apply makes it one undoable change. */
export function MonitorRoutePlan({
  plan,
  applying,
  onApply,
  onCancel,
}: MonitorRoutePlanProps) {
  const { t } = useTranslation('mixing')
  const blocked = plan.conflicts.length > 0 || plan.needsChoice !== undefined
  return (
    <div
      data-testid={`monitor-plan-${plan.mixKey}`}
      className="flex flex-col gap-2 rounded-lg bg-field p-3"
    >
      <p className="text-xs font-medium text-fg-label">
        {t('monitor.routeTitle')}
      </p>
      {plan.changes.length === 0 && !blocked && (
        <p className="text-sm text-fg-body">{t('monitor.routeNothing')}</p>
      )}
      {plan.changes.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {plan.changes.map((change) => (
            <li key={change.address} className="text-sm text-fg-body">
              <span className="block">{planText(change.purpose, t)}</span>
              {(change.fromText ?? change.from) !== null && (
                <span className="block text-xs text-fg-hint">
                  {t('monitor.routeChange', {
                    from: change.fromText
                      ? planText(change.fromText, t)
                      : String(change.from),
                    to: change.valueText
                      ? planText(change.valueText, t)
                      : String(change.value),
                  })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {plan.notes.map((note) => (
        <p key={JSON.stringify(note)} className="text-xs text-fg-hint">
          {planText(note, t)}
        </p>
      ))}
      {[
        // No free send: the plan's warning says so; the person is told whom to ask.
        ...(plan.needsChoice
          ? [t('monitor.routeNeedsChoice')]
          : plan.warnings.map((w) => planText(w, t))),
        ...(plan.conflicts.length
          ? [
              `${t('monitor.routeConflicts')} ${plan.conflicts.map((c) => planText(c, t)).join(' ')}`,
            ]
          : []),
      ].map((line) => (
        <p key={line} className="flex gap-2 text-sm text-fg-body">
          <AlertTriangle
            aria-hidden="true"
            strokeWidth={1.75}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-label"
          />
          {line}
        </p>
      ))}
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-11 rounded-lg px-4 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          {t('monitor.cancel')}
        </button>
        <button
          type="button"
          onClick={onApply}
          disabled={blocked || applying}
          data-testid={`monitor-apply-${plan.mixKey}`}
          className="h-11 rounded-lg bg-primary px-4 text-sm font-medium text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-focus focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('monitor.apply')}
        </button>
      </div>
    </div>
  )
}
