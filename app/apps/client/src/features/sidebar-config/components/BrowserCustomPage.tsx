import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { PageHeader } from '~/ui/page'
import { getIconComponent } from '../hooks/useResolvedSidebarItems'
import type { CustomPageMenuItem } from '../types'
import { frameSandbox } from '../utils/frameSandbox'
import { refusedFrameSite } from '../utils/refusedFrameSite'
import { transformToEmbedUrl } from '../utils/transformEmbedUrl'
import { openWebPageInNewTab } from '../utils/webPageUrl'

/** A site that refuses frames: what it is, and a button that opens it. */
function OpenInNewTab({
  page,
  site,
}: {
  page: CustomPageMenuItem
  site: string
}) {
  const { t } = useTranslation('settings')
  const Icon = getIconComponent(page.iconName)
  return (
    <div
      data-testid="custom-page-new-tab"
      className="flex h-full min-h-[20rem] items-center justify-center px-4"
    >
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <Icon className="h-8 w-8 text-fg-label" strokeWidth={1.5} />
        <h1 className="text-base font-medium text-fg">
          {t('sections.sidebar.newTab.title', { site })}
        </h1>
        <p className="text-sm text-fg-hint">
          {t('sections.sidebar.newTab.hint', { site })}
        </p>
        <Button
          size="lg"
          className="mt-2"
          onClick={() => openWebPageInNewTab(page.url)}
        >
          <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
          {t('sections.sidebar.newTab.open', { site })}
        </Button>
      </div>
    </div>
  )
}

/**
 * A custom page in a browser, which has no webviews: inside the page when
 * its site allows frames, with a way to open it in a tab of its own (the
 * browser can't tell when a site refuses, so it is always there). Its URL
 * is a web page: CustomPageView shows nothing else.
 */
export function BrowserCustomPage({ page }: { page: CustomPageMenuItem }) {
  const { t } = useTranslation('settings')
  const site = refusedFrameSite(page.url)
  if (site) return <OpenInNewTab page={page} site={site} />

  return (
    <div className="flex h-full min-h-[24rem] flex-col gap-3">
      <PageHeader
        title={page.title}
        actions={
          <button
            type="button"
            onClick={() => openWebPageInNewTab(page.url)}
            className="inline-flex h-8 touch:h-11 items-center gap-2 rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
            <span className={PHONE_BAR_LABEL}>
              {t('sections.sidebar.newTab.openInTab')}
            </span>
          </button>
        }
      />
      <iframe
        src={transformToEmbedUrl(page.url)}
        title={page.title}
        // A site paints on a browser page's canvas (white) as in a tab of
        // its own; the app's dark theme behind it would hide its text.
        className="min-h-0 w-full flex-1 rounded-xl border border-line bg-[Canvas] [color-scheme:light]"
        sandbox={frameSandbox(page.url)}
        allow="clipboard-write; clipboard-read; fullscreen"
      />
    </div>
  )
}
