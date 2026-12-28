import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StorageRequestDialog } from '~/features/church-videos'
import { Button } from '~/ui/button/Button'
import { RowSettingsLink } from './RowSettingsLink'

/**
 * A church with nowhere to put its videos adds its own S3 storage, or asks
 * Church Hub for some.
 */
export function StorageActions({ canRequest }: { canRequest: boolean }) {
  const { t } = useTranslation('videos')
  const [asks, setAsks] = useState(false)

  return (
    <>
      <RowSettingsLink to="/settings/livestream/hls" testId="watch-add-storage">
        {t('watch.storageLink')}
      </RowSettingsLink>
      {canRequest && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setAsks(true)}
          data-testid="watch-request-storage"
        >
          {t('watch.requestStorage')}
        </Button>
      )}
      {asks && <StorageRequestDialog onClose={() => setAsks(false)} />}
    </>
  )
}
