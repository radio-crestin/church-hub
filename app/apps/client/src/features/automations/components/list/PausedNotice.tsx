import { Pause } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { AutomationsState } from '../../types'
import { joinNames } from '../../utils/joinNames'

/** Says that automations are paused, and which, so a silent hall is no riddle. */
export function PausedNotice({ paused, canPause }: AutomationsState) {
  const { t, i18n } = useTranslation('automations')
  if (paused.length === 0) return null
  const all = canPause.every((type) => paused.includes(type))
  return (
    <p
      role="status"
      data-testid="automations-paused"
      className="flex items-start gap-2.5 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-fg"
    >
      <Pause
        aria-hidden
        strokeWidth={1.5}
        className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
      />
      {all && canPause.length > 0
        ? t('pause.allPaused')
        : t('pause.somePaused', {
            groups: joinNames(
              paused.map((type) => t(`groups.${type}`)),
              i18n.language,
            ),
          })}
    </p>
  )
}
