import { useNavigate } from '@tanstack/react-router'
import { ShieldX, WifiOff } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePathname } from '~/hooks/usePathname'
import { PageHeader } from './page'
import { getFirstAccessibleRoute } from './utils/getFirstAccessibleRoute'
import { useSidebarConfig } from '../features/sidebar-config/hooks'
import type { PagePermission } from '../features/users/types'
import { useIsPhone } from '../hooks/useIsPhone'
import { usePermissions } from '../provider/permissions-provider'

interface PagePermissionGuardProps {
  permission: PagePermission
  children: ReactNode
}

/** The page's name: in the top bar on a phone, else over its explanation. */
function RefusalTitle({ children }: { children: string }) {
  const isPhone = useIsPhone()
  return isPhone ? (
    <PageHeader title={children} />
  ) : (
    <h1 className="text-base font-semibold text-fg mb-1.5">{children}</h1>
  )
}

function ConnectionLostPage() {
  const { t } = useTranslation('common')
  const { refresh } = usePermissions()

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center">
      <WifiOff strokeWidth={1.5} className="w-8 h-8 text-fg-hint mb-4" />
      <RefusalTitle>{t('errors.connectionLostTitle')}</RefusalTitle>
      <p className="text-sm text-fg-label mb-4 max-w-md">
        {t('errors.connectionLost')}
      </p>
      <button
        onClick={() => refresh()}
        className="h-9 px-4 bg-primary text-sm font-medium text-white rounded-lg hover:bg-indigo-700 transition-colors"
      >
        {t('buttons.retry')}
      </button>
    </div>
  )
}

function NoPermissionPage() {
  const { t } = useTranslation('common')
  const { refresh } = usePermissions()

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center">
      <ShieldX strokeWidth={1.5} className="w-8 h-8 text-fg-hint mb-4" />
      <RefusalTitle>{t('errors.noPermissionTitle')}</RefusalTitle>
      <p className="text-sm text-fg-label mb-4 max-w-md">
        {t('errors.noPermission')}
      </p>
      <p className="text-xs text-fg-hint mb-4">{t('errors.contactAdmin')}</p>
      <button
        onClick={() => refresh()}
        className="h-9 px-4 bg-primary text-sm font-medium text-white rounded-lg hover:bg-indigo-700 transition-colors"
      >
        {t('buttons.retry')}
      </button>
    </div>
  )
}

export function PagePermissionGuard({
  permission,
  children,
}: PagePermissionGuardProps) {
  const { hasPermission, isLoading, isConnectionError } = usePermissions()
  const { config: sidebarConfig, isLoading: isSidebarLoading } =
    useSidebarConfig()
  const navigate = useNavigate()
  const pathname = usePathname()
  const [hasAttemptedRedirect, setHasAttemptedRedirect] = useState(false)

  const isPermissionDenied =
    !isLoading && !isConnectionError && !hasPermission(permission)

  useEffect(() => {
    // Only attempt redirect once when permission is denied
    if (isPermissionDenied && !isSidebarLoading && !hasAttemptedRedirect) {
      const firstAccessibleRoute = getFirstAccessibleRoute(
        sidebarConfig,
        hasPermission,
        pathname,
      )

      if (firstAccessibleRoute) {
        setHasAttemptedRedirect(true)
        navigate({ to: firstAccessibleRoute, replace: true })
      }
    }
  }, [
    isPermissionDenied,
    sidebarConfig,
    isSidebarLoading,
    hasPermission,
    navigate,
    pathname,
    hasAttemptedRedirect,
  ])

  if (isLoading || (isPermissionDenied && isSidebarLoading)) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-fg-label" />
      </div>
    )
  }

  if (isConnectionError) {
    return <ConnectionLostPage />
  }

  if (!hasPermission(permission)) {
    // Show no permission page only if there's no accessible route to redirect to
    return <NoPermissionPage />
  }

  return <>{children}</>
}
