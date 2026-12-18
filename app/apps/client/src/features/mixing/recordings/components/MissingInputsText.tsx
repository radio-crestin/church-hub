import { useTranslation } from 'react-i18next'

import type { PlanText } from '../../types'
import { planText } from '../../utils/planText'

/** The inputs a recording leaves out, and why, in the person's language. */
export function MissingInputsText({
  missing,
}: {
  missing: { labels: PlanText; why: PlanText }
}) {
  const { t } = useTranslation('mixing')
  return (
    <p className="text-sm text-fg-hint">
      {t('recordings.routing.missing', {
        labels: planText(missing.labels, t),
        why: planText(missing.why, t),
      })}
    </p>
  )
}
