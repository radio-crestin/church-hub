import { Check, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SoundSync } from '../types'

/** Whether OBS's sound and the cameras match, or why they must be measured again. */
export function SoundSyncLine({ sync }: { sync: SoundSync }) {
  const { t, i18n } = useTranslation('mixing')
  const { again, measuredAt } = sync
  const Icon = again ? TriangleAlert : Check
  const date = measuredAt
    ? new Date(measuredAt).toLocaleDateString(i18n.language, {
        dateStyle: 'long',
      })
    : ''
  return (
    <p
      data-testid="obs-sound-sync"
      data-again={again ?? undefined}
      className="flex items-start gap-2 text-sm text-fg-body"
    >
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${again ? 'text-warning' : 'text-ok'}`}
        strokeWidth={1.5}
        aria-hidden
      />
      {again ? t(`cameras.sync.${again}`) : t('cameras.sync.matched', { date })}
    </p>
  )
}
