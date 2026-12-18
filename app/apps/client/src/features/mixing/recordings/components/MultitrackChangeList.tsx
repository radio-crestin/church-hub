import { useTranslation } from 'react-i18next'

import { planText } from '../../utils/planText'
import type { RoutingChange } from '../types'

/** X32 and the practice mixer: the card blocks a recording switches to the inputs. */
export function MultitrackChangeList({
  changes,
}: {
  changes: RoutingChange[]
}) {
  const { t } = useTranslation('mixing')
  if (changes.length === 0) {
    return (
      <p className="text-sm text-fg-hint">{t('recordings.routing.ready')}</p>
    )
  }
  return (
    <ul
      data-testid="mixing-recordings-routing-changes"
      className="flex flex-col divide-y divide-line rounded-lg border border-line"
    >
      {changes.map((change) => (
        <li
          key={change.address}
          className="flex min-h-10 flex-col justify-center gap-0.5 px-3 py-2 text-sm"
        >
          <span className="text-fg-body">{planText(change.purpose, t)}</span>
          {change.from !== undefined && (
            <span className="text-xs text-fg-hint tabular-nums">
              {t('recordings.routing.fromTo', {
                from: change.from,
                to: change.value,
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
