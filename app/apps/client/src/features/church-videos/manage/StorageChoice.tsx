import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { StorageRequestDialog } from './StorageRequestDialog'
import type { StorageRequest } from '../service/churchVideosApi'
import { formatDay } from '../utils/videoTimes'

/**
 * A church with nowhere to put its videos: it adds its own S3 storage, or
 * asks Church Hub for some and sees that it asked.
 */
export function StorageChoice({ request }: { request: StorageRequest | null }) {
  const { t, i18n } = useTranslation('videos')
  const { hasPermission } = usePermissions()
  const [asks, setAsks] = useState(false)

  return (
    <div className="space-y-3" data-testid="watch-storage">
      <p className="max-w-prose text-sm text-fg-label">{t('watch.storage')}</p>
      {request && (
        <p
          role="status"
          data-testid="storage-request-sent"
          className="max-w-prose rounded-lg bg-field px-3 py-2 text-sm text-fg-body"
        >
          {t(request.doneAt ? 'storageRequest.done' : 'storageRequest.sent', {
            contact: request.contact,
            day: formatDay(request.requestedAt, i18n.language),
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {hasPermission('settings.view') && (
          <Link
            to="/settings/livestream/hls"
            data-testid="watch-add-storage"
            className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
          >
            {t('watch.storageLink')}
          </Link>
        )}
        {!request && (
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
      </div>
      {asks && <StorageRequestDialog onClose={() => setAsks(false)} />}
    </div>
  )
}
