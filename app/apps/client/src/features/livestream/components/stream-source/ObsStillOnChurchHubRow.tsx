import { useTranslation } from 'react-i18next'

import { RestoreObsButton } from './RestoreObsButton'
import { useObsRelaySetup } from '../../hooks'

/**
 * With "OBS → YouTube" picked while OBS still streams to Church Hub: says so,
 * with the way back to OBS's own settings.
 */
export function ObsStillOnChurchHubRow({ locked }: { locked: boolean }) {
  const { t } = useTranslation('livestream')
  const { setup } = useObsRelaySetup(true)
  if (!setup?.connected || !setup.pointsToChurchHub || !setup.canRestore)
    return null

  return (
    <div
      className="mt-3 flex flex-wrap items-center justify-between gap-3"
      data-testid="obs-still-on-church-hub"
    >
      <p className="min-w-0 flex-1 text-sm text-fg-body">
        {t('sourceSettings.relay.obs.stillOnChurchHub')}
      </p>
      <RestoreObsButton disabled={locked} />
    </div>
  )
}
