import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HostFxNotice } from './HostFxNotice'
import type { PlanText } from '../../types'
import { planText } from '../../utils/planText'
import type { RoutingChange } from '../types'

interface RoutingChangesProps {
  changes: RoutingChange[]
  notes: PlanText[]
  warnings: PlanText[]
  conflicts: PlanText[]
}

const shown = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === '' ? '—' : String(value)

/** What a routing plan changes on the console, value by value in words, then what to know before applying it. */
export function RoutingChanges({
  changes,
  notes,
  warnings,
  conflicts,
}: RoutingChangesProps) {
  const { t } = useTranslation('mixing')
  const say = (text: PlanText | undefined) =>
    text === undefined ? undefined : planText(text, t)
  const lines = (texts: PlanText[]) => texts.map((text) => say(text) as string)
  return (
    <div className="space-y-3" data-testid="hostfx-routing-changes">
      {conflicts.length > 0 && (
        <HostFxNotice testId="hostfx-routing-conflicts">
          <p className="font-medium text-fg">{t('hostFx.changes.conflicts')}</p>
          {lines(conflicts).map((text) => (
            <p key={text}>{text}</p>
          ))}
        </HostFxNotice>
      )}
      {changes.length === 0 ? (
        conflicts.length === 0 && (
          <p className="text-sm text-fg-label">{t('hostFx.changes.none')}</p>
        )
      ) : (
        <>
          <p className="text-sm text-fg-label">
            {t('hostFx.changes.count', { count: changes.length })}
          </p>
          <ol className="divide-y divide-line rounded-lg border border-line">
            {changes.map((change) => (
              <li
                key={change.address}
                className="px-3 py-2"
                data-testid="hostfx-routing-change"
              >
                <p className="text-sm text-fg">{say(change.purpose)}</p>
                <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-fg-hint">
                  <span className="truncate">{change.address}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-fg-label">
                    {say(change.fromText) ?? shown(change.from)}
                    <ArrowRight aria-hidden="true" size={12} strokeWidth={2} />
                    <span className="text-fg">
                      {say(change.valueText) ?? shown(change.value)}
                    </span>
                  </span>
                </p>
              </li>
            ))}
          </ol>
        </>
      )}
      {warnings.length > 0 && (
        <HostFxNotice testId="hostfx-routing-warnings">
          {lines(warnings).map((text) => (
            <p key={text}>{text}</p>
          ))}
        </HostFxNotice>
      )}
      {notes.length > 0 && (
        <ul className="space-y-1 text-xs text-fg-hint">
          {lines(notes).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
