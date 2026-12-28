import { useTranslation } from 'react-i18next'

import { PlayerStep } from './PlayerStep'
import { StepLink } from './StepLink'

/** OBS sends its video past Church Hub: the way to send it through. */
export function SourceStep() {
  const { t } = useTranslation('videos')
  return (
    <PlayerStep
      actions={
        <StepLink to="/settings/livestream/source">
          {t('watch.sourceLink')}
        </StepLink>
      }
    >
      <span data-testid="watch-source">{t('watch.source')}</span>
    </PlayerStep>
  )
}
