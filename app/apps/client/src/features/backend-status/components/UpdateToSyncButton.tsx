import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { Button } from '~/ui/button'

interface UpdateToSyncButtonProps {
  className?: string
  /** Hears that it was pressed: a popover it is in closes. */
  onPress?: () => void
}

/**
 * The way to a version that syncs: the updates page, or, in the web app, its
 * new version, there once the page is loaded again.
 */
export function UpdateToSyncButton({
  className = '',
  onPress,
}: UpdateToSyncButtonProps) {
  const { t } = useTranslation('sidebar')
  const navigate = useNavigate()
  return (
    <Button
      size="sm"
      variant="secondary"
      className={`max-md:min-h-11 ${className}`}
      onClick={() => {
        onPress?.()
        if (isWebApp) window.location.reload()
        else void navigate({ to: '/settings/updates' })
      }}
      data-testid="update-to-sync-button"
    >
      {t(`backendStatus.update.action.${isWebApp ? 'web' : 'app'}`)}
    </Button>
  )
}
