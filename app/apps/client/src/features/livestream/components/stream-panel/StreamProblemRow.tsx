import { useTranslation } from 'react-i18next'

import type { ObsProblem, StreamSource } from '../../types'
import { OpenStreamSourceButton } from '../OpenStreamSourceButton'

/** Put right on the Stream source page. */
const FIXED_IN_SETTINGS: ObsProblem['reason'][] = [
  'still-on-church-hub',
  'wrong-key',
]

/** What keeps OBS's stream from coming in, and what to do about it. */
export function StreamProblemRow({
  problem: { reason },
  source,
}: {
  problem: ObsProblem
  source: StreamSource
}) {
  const { t } = useTranslation('livestream')
  return (
    <div
      className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2"
      data-testid="stream-problem"
      data-reason={reason}
    >
      <p role="alert" className="min-w-0 flex-1 basis-64 text-warning">
        {t(`problem.obs.${reason}`, {
          source: t(`sourceSettings.source.${source}.title`),
        })}
      </p>
      {FIXED_IN_SETTINGS.includes(reason) && (
        <OpenStreamSourceButton label={t('stream.refused.open')} />
      )}
    </div>
  )
}
