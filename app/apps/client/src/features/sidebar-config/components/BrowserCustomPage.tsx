import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { FramedPage } from './FramedPage'
import { PageNotice } from './PageNotice'
import { getIconComponent } from '../hooks/useResolvedSidebarItems'
import type { CustomPageMenuItem } from '../types'
import { refusedFrameSite } from '../utils/refusedFrameSite'
import { openWebPageInNewTab } from '../utils/webPageUrl'

/**
 * A custom page in a browser, which has no webviews: inside the page when
 * its site allows frames, with a way to open it in a tab of its own (the
 * browser can't tell when a site refuses, so it is always there). Its URL
 * is a web page: CustomPageView shows nothing else.
 */
export function BrowserCustomPage({ page }: { page: CustomPageMenuItem }) {
  const { t } = useTranslation('settings')
  const site = refusedFrameSite(page.url)
  const open = () => openWebPageInNewTab(page.url)

  if (site) {
    return (
      <PageNotice
        testId="custom-page-new-tab"
        pageTitle={page.title}
        icon={getIconComponent(page.iconName)}
        title={t('sections.sidebar.newTab.title', { site })}
        hint={t('sections.sidebar.newTab.hint', { site })}
        actions={
          <Button size="lg" onClick={open}>
            <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
            {t('sections.sidebar.newTab.open', { site })}
          </Button>
        }
      />
    )
  }

  return (
    <FramedPage
      page={page}
      openLabel={t('sections.sidebar.newTab.openInTab')}
      onOpen={open}
    />
  )
}
