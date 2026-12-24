import { SkipBack, SkipForward } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

const ICONS = { previous: SkipBack, next: SkipForward }

/** To the queue's previous or next track; greyed out when there is none. */
export function SkipButton({
  to,
  onSkip,
  disabled,
  className,
  testId,
}: {
  to: 'previous' | 'next'
  onSkip: () => void
  disabled: boolean
  className: string
  testId: string
}) {
  const { t } = useTranslation('music')
  const label = t(`player.${to}`)
  const Icon = ICONS[to]

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      onClick={onSkip}
      disabled={disabled}
      aria-label={label}
      title={label}
      data-testid={testId}
    >
      <Icon className="h-4 w-4" strokeWidth={1.5} />
    </Button>
  )
}
