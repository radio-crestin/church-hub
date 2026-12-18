import { Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { BackButton } from '~/ui/button'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { SettingsShell } from './SettingsShell'
import { SettingsSidebar } from './SettingsSidebar'
import { setLastSettingsSection } from '../lastSection'
import { findParentPage } from '../registry'

/**
 * The settings page: the category rail and the open page (Outlet) in the
 * settings shell, the window's full height. On a phone the index is the
 * list and a page has a link back to it; a subpage leads back to the page
 * above it, on every screen.
 */
export function SettingsLayout() {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const isIndex = pathname === '/settings' || pathname === '/settings/'
  const parentPage = findParentPage(pathname)

  // Remember the section the operator has open so re-entering Settings (after
  // visiting another sidebar page) reopens it instead of the first section.
  useEffect(() => {
    if (!isIndex) setLastSettingsSection(pathname)
  }, [pathname, isIndex])

  return (
    <PagePermissionGuard permission="settings.view">
      <SettingsShell
        title={t('title')}
        rail={<SettingsSidebar />}
        showsRail={isIndex}
        className="min-h-full md:h-[calc(100dvh_-_3rem)]"
        contentTestId="settings-panel"
      >
        {parentPage ? (
          <div className="mb-4">
            <BackButton
              destination={t(parentPage.labelKey)}
              onClick={() => navigate({ to: parentPage.to })}
              testId="settings-back"
              className="-ml-2"
            />
          </div>
        ) : (
          !isIndex && (
            <div className="mb-4 md:hidden">
              <BackButton
                destination={t('title')}
                onClick={() => navigate({ to: '/settings' })}
                testId="settings-back"
                className="-ml-2"
              />
            </div>
          )
        )}
        <Outlet />
      </SettingsShell>
    </PagePermissionGuard>
  )
}
