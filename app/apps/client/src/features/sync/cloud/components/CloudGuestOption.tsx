import { UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  isServiceUnreachable,
  ServiceUnreachableText,
} from '~/features/backend-status'
import { Button } from '~/ui/button'
import { useCloudAction } from '../hooks'
import { connectAsGuest } from '../service'

/**
 * Cloud sync without a Google account: a guest church, which nobody owns
 * and which has no cloud backups until someone signs in to claim it.
 */
export function CloudGuestOption({ disabled = false }: { disabled?: boolean }) {
  const { t } = useTranslation('settings')
  const guest = useCloudAction(connectAsGuest)

  return (
    <div className="rounded-xl border border-line p-4">
      <h4 className="text-sm font-medium text-fg">
        {t('sections.churchHubCloud.guest.title')}
      </h4>
      <p className="mt-0.5 mb-3 text-xs text-fg-hint">
        {t('sections.cloudSync.off.ownerHint')}
      </p>
      <Button
        size="sm"
        className="max-md:min-h-11"
        variant="outline"
        disabled={disabled || guest.isPending}
        onClick={() => guest.mutate(undefined)}
        data-testid="cloud-continue-guest"
      >
        <UserRound strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.cloudSync.off.guest')}
      </Button>
      {guest.error &&
        (isServiceUnreachable(guest.error) ? (
          <ServiceUnreachableText />
        ) : (
          <p className="mt-2 text-xs text-fg" role="alert">
            {t('sections.cloudSync.off.failed')}
          </p>
        ))}
    </div>
  )
}
