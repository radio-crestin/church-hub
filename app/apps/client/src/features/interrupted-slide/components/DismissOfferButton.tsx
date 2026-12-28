import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { InterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'

interface DismissOfferButtonProps {
  offer: InterruptedSlideOffer
  className?: string
}

export function DismissOfferButton({
  offer,
  className,
}: DismissOfferButtonProps) {
  const { t } = useTranslation('presentation')
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      onClick={offer.dismiss}
      disabled={offer.isBusy}
      aria-label={t('interrupted.dismiss')}
      data-testid="interrupted-slide-dismiss"
    >
      <X size={16} strokeWidth={1.5} />
    </Button>
  )
}
