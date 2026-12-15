import { useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { PageHeader } from '~/ui/page'
import { SettingsPageShell } from './SettingsPageShell'
import { SettingsSidebar } from './SettingsSidebar'
import { setLastSettingsSection } from '../lastSection'

/**
 * The settings page shell: a left category accordion + a content pane (Outlet)
 * wrapped in one bordered card. Full height with each column scrolling
 * independently. Responsive master-detail — on mobile the index shows the
 * full-width category list and a leaf shows its panel with a back link. A
 * subpage leads back to the page above it, on every screen.
 */
export function SettingsLayout() {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const isIndex = pathname === '/settings' || pathname === '/settings/'

  // Remember the section the operator has open so re-entering Settings (after
  // visiting another sidebar page) reopens it instead of the first section.
  useEffect(() => {
    if (!isIndex) setLastSettingsSection(pathname)
  }, [pathname, isIndex])

  return (
    <PagePermissionGuard permission="settings.view">
      <div className="flex min-h-full flex-col md:h-[calc(100dvh_-_3rem)] md:overflow-hidden md:flex-row md:rounded-xl md:border md:border-line md:bg-panel">
        {/* Category rail */}
        <aside
          className={`${
            isIndex ? 'flex' : 'hidden'
          } min-h-0 w-full shrink-0 flex-col md:flex md:border-line md:bg-panel md:w-56 md:border-r lg:w-60`}
        >
          {/* On a phone the categories are the page: the app's top bar. */}
          <div className="contents md:hidden">
            <PageHeader title={t('title')} />
          </div>
          <div className="hidden shrink-0 md:block md:px-4 md:pt-4 md:pb-3">
            <h2 className="text-base font-semibold text-fg">{t('title')}</h2>
          </div>
          <div className="scrollbar-thin min-h-0 flex-1 pt-4 pb-4 md:overflow-y-auto md:px-3 md:pt-0">
            <SettingsSidebar />
          </div>
        </aside>

        {/* Content pane */}
        <section
          className={`${
            isIndex ? 'hidden' : 'flex'
          } min-h-0 min-w-0 flex-1 flex-col md:flex md:bg-app`}
        >
          <div className="scrollbar-thin min-h-0 flex-1 md:overflow-y-auto">
            <div
              className="flex min-h-full w-full flex-col gap-4 md:p-6"
              data-testid="settings-panel"
            >
              <SettingsPageShell />
            </div>
          </div>
        </section>
      </div>
    </PagePermissionGuard>
  )
}
