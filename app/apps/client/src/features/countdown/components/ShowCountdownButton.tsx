import { Timer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ShowCountdownDialog } from './ShowCountdownDialog'
import { useCanShowCountdown } from '../hooks/useCanShowCountdown'

/** The Control Room's way to a countdown without a presentation. */
export function ShowCountdownButton() {
  const { t } = useTranslation('countdown')
  const canShow = useCanShowCountdown()
  const [isOpen, setIsOpen] = useState(false)
  if (!canShow && !isOpen) return null

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setIsOpen(true)}
        data-testid="control-room-countdown"
      >
        <Timer size={16} strokeWidth={1.5} />
        {t('title')}
      </Button>
      {isOpen && <ShowCountdownDialog onClose={() => setIsOpen(false)} />}
    </>
  )
}
