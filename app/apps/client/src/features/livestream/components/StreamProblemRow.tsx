import { useTranslation } from 'react-i18next'

import { OpenStreamSourceButton } from './OpenStreamSourceButton'
import type { StreamProblem, StreamSource } from '../types'

/** Put right on the Stream source page. */
const FIXED_IN_SETTINGS: StreamProblem['reason'][] = [
  'still-on-church-hub',
  'wrong-key',
]

/** What keeps OBS's stream from coming in, and what to do about it. */
export function StreamProblemRow({
  problem: { reason },
  source,
}: {
  problem: StreamProblem
  source: StreamSource
}) {
  const { t } = useTranslation('livestream')
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2"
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
