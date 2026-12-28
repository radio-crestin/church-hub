import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { InterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'

interface PutBackButtonProps {
  offer: InterruptedSlideOffer
  /** "Put back" alone, where the whole sentence has no room. */
  short?: boolean
  className?: string
}

export function PutBackButton({
  offer,
  short = false,
  className,
}: PutBackButtonProps) {
  const { t } = useTranslation('presentation')
  return (
    <Button
      className={className}
      onClick={offer.putBack}
      disabled={offer.isBusy}
      aria-label={short ? t('interrupted.putBack') : undefined}
      data-tooltip=""
      data-testid="interrupted-slide-resume"
    >
      {t(short ? 'interrupted.putBackShort' : 'interrupted.putBack')}
    </Button>
  )
}
