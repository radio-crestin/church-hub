import { Link } from '@tanstack/react-router'
import { Trans, useTranslation } from 'react-i18next'

/** OBS is not connected: type the values in by hand, or connect it. */
export function ObsNotConnected() {
  const { t } = useTranslation('livestream')
  return (
    <Trans
      t={t}
      i18nKey="sourceSettings.relay.obs.notConnected"
      components={{
        obs: (
          <Link
            to="/settings/livestream/obs"
            className="font-medium text-focus hover:underline"
          />
        ),
      }}
    />
  )
}
