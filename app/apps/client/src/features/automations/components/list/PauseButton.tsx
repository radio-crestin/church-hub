import { Pause, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { usePauseAutomations } from '../../hooks/usePauseAutomations'
import type { AutomationsState } from '../../types'

/** Pauses every automation that touches the service at once, or lets them all go on. */
export function PauseButton({ paused, canPause }: AutomationsState) {
  const { t } = useTranslation('automations')
  const pause = usePauseAutomations()
  if (canPause.length === 0) return null
  const resume = canPause.every((type) => paused.includes(type))
  const Icon = resume ? Play : Pause
  return (
    <Button
      variant="raised"
      disabled={pause.isPending}
      onClick={() => pause.mutate({ types: canPause, paused: !resume })}
      data-testid="automations-pause"
    >
      <Icon aria-hidden strokeWidth={1.5} className="h-4 w-4" />
      <span className={PHONE_BAR_LABEL}>
        {t(resume ? 'pause.resumeAll' : 'pause.all')}
      </span>
    </Button>
  )
}
