import { useTranslation } from 'react-i18next'

import type { InterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'

/** Which slide it is, a line each: its program, its title, its place in it. */
export function OfferWords({ offer }: { offer: InterruptedSlideOffer }) {
  const { t } = useTranslation('presentation')
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-xs text-fg-hint">
        {offer.program ?? t('interrupted.wasOnScreen')}
      </p>
      <p
        data-testid="interrupted-slide-name"
        data-tooltip={offer.title}
        className="truncate text-sm leading-tight font-medium text-fg"
      >
        {offer.title}
      </p>
      {offer.place && (
        <p className="truncate text-xs text-fg-label">{offer.place}</p>
      )}
    </div>
  )
}
