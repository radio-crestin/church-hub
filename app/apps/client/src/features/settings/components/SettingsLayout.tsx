import { useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { SettingsPageShell } from './SettingsPageShell'
import { SettingsShell } from './SettingsShell'
import { SettingsSidebar } from './SettingsSidebar'
import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import { setLastSettingsSection } from '../lastSection'
import { settingsPagePermission } from '../registry'

/**
 * The settings page: the category rail and the open page in the settings
 * shell, the window's full height. On a phone the index is the list and a
 * page has a link back to it; a subpage leads back to the page above it, on
 * every screen (SettingsPageShell).
 */
export function SettingsLayout() {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const permission = settingsPagePermission(
    pathname,
    useSettingsVisibilityContext(),
  )
  const isIndex = pathname === '/settings' || pathname === '/settings/'

  // Remember the section the operator has open so re-entering Settings (after
  // visiting another sidebar page) reopens it instead of the first section.
  useEffect(() => {
    if (!isIndex) setLastSettingsSection(pathname)
  }, [pathname, isIndex])

  return (
    <PagePermissionGuard permission={permission}>
      <SettingsShell
        title={t('title')}
        rail={<SettingsSidebar />}
        showsRail={isIndex}
        className="min-h-full md:h-[calc(100dvh_-_3rem)]"
        contentTestId="settings-panel"
      >
        <div className="flex flex-1 flex-col gap-4">
          <SettingsPageShell />
        </div>
      </SettingsShell>
    </PagePermissionGuard>
  )
}
