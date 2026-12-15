import { Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BackButton } from '~/ui/button'
import { PageHeader, PageShellContext } from '~/ui/page'
import { findParentPage, settingsPageLabelKey } from '../registry'

/**
 * A settings page inside the settings pane, under the app's one top bar: the
 * way back (to the page above it; to Settings on a phone) goes in the page's
 * own header, and a page that draws none gets one with its name.
 */
export function SettingsPageShell() {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [headerCount, setHeaderCount] = useState(0)

  const onHeaderMount = useCallback(() => {
    setHeaderCount((count) => count + 1)
    return () => setHeaderCount((count) => count - 1)
  }, [])

  const back = useMemo(() => {
    const parentPage = findParentPage(pathname)
    if (parentPage) {
      return (
        <BackButton
          destination={t(parentPage.labelKey)}
          onClick={() => navigate({ to: parentPage.to })}
          testId="settings-back"
        />
      )
    }
    // On a computer the categories stay beside the page: no way back needed.
    return (
      <span className="contents md:hidden">
        <BackButton
          destination={t('title')}
          onClick={() => navigate({ to: '/settings' })}
          testId="settings-back"
        />
      </span>
    )
  }, [pathname, t, navigate])
  const shell = useMemo(() => ({ back, onHeaderMount }), [back, onHeaderMount])
  const labelKey = settingsPageLabelKey(pathname)

  return (
    <>
      {headerCount === 0 && labelKey && (
        <PageHeader title={t(labelKey)} back={back} />
      )}
      <PageShellContext.Provider value={shell}>
        <Outlet />
      </PageShellContext.Provider>
    </>
  )
}
