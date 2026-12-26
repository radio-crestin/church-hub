import { ExternalLink, Loader2, RotateCw, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { openExternalUrl } from '~/features/livestream/utils/openInBrowser'
import { Button } from '~/ui/button'
import { PhoneTopBar } from '~/ui/layout/phone-top-bar'
import { FramedPage } from './FramedPage'
import { PageNotice } from './PageNotice'
import { getIconComponent } from '../hooks/useResolvedSidebarItems'
import { useSiteRefusesFrame } from '../hooks/useSiteRefusesFrame'
import type { CustomPageMenuItem } from '../types'
import { transformToEmbedUrl } from '../utils/transformEmbedUrl'

/**
 * A custom page in the phone app, which has no webviews to lay over its
 * window: inside the page when its site allows it, else a button that opens
 * it in the phone's browser. The site is asked first, as a refused or
 * unreachable one would only leave an empty frame.
 */
export function PhoneCustomPage({ page }: { page: CustomPageMenuItem }) {
  const { t } = useTranslation('settings')
  const site = useSiteRefusesFrame(transformToEmbedUrl(page.url))
  const open = () => void openExternalUrl(page.url)
  const openLabel = t('sections.sidebar.openInBrowser')

  if (site.isError) {
    return (
      <PageNotice
        testId="custom-page-unreachable"
        pageTitle={page.title}
        icon={WifiOff}
        title={t('sections.sidebar.phonePage.unreachable', {
          page: page.title,
        })}
        hint={t('sections.sidebar.phonePage.unreachableHint')}
        actions={
          <>
            <Button
              size="lg"
              onClick={() => void site.refetch()}
              disabled={site.isFetching}
            >
              <RotateCw
                className={`h-4 w-4 ${site.isFetching ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
              {t('common:buttons.retry')}
            </Button>
            <Button size="lg" variant="raised" onClick={open}>
              <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
              {openLabel}
            </Button>
          </>
        }
      />
    )
  }

  if (site.isPending) {
    return (
      <div className="flex h-full min-h-[20rem] items-center justify-center">
        <PhoneTopBar title={page.title} />
        <Loader2
          strokeWidth={1.5}
          className="h-8 w-8 animate-spin text-fg-hint"
        />
      </div>
    )
  }

  if (site.data) {
    return (
      <PageNotice
        testId="custom-page-phone-browser"
        pageTitle={page.title}
        icon={getIconComponent(page.iconName)}
        title={t('sections.sidebar.phonePage.title', { page: page.title })}
        hint={t('sections.sidebar.phonePage.hint')}
        actions={
          <Button size="lg" onClick={open}>
            <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
            {openLabel}
          </Button>
        }
      />
    )
  }

  return <FramedPage page={page} openLabel={openLabel} onOpen={open} />
}
