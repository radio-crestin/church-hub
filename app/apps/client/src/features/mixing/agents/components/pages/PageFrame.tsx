import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { SILENT_WHILE_HIDDEN } from '~/features/kept-pages/utils/silentWhileHidden'
import { useOnScreen } from '../../hooks/useOnScreen'
import { usePage } from '../../hooks/usePage'
import { usePageBridge } from '../../hooks/usePageBridge'
import { usePageHtml } from '../../hooks/usePageHtml'
import { sourceKey } from '../../utils/sourceKey'

interface PageFrameProps {
  id: string
}

/**
 * An agent's page, sandboxed: scripts only, no same-origin, and the page's
 * own CSP allows no network; it reads the app through usePageBridge, and a
 * live page gets its data only while it is on screen.
 */
export function PageFrame({ id }: PageFrameProps) {
  const { t } = useTranslation('mixing')
  const page = usePage(id)
  const html = usePageHtml(id, page.data ? sourceKey(page.data) : null)
  const frame = useRef<HTMLIFrameElement>(null)
  const onScreen = useOnScreen(frame)
  usePageBridge(frame, page.data, onScreen)

  if (page.isError) {
    return (
      <p className="p-3 text-sm text-fg-hint" data-testid="mixing-page-gone">
        {t('agents.pages.gone')}
      </p>
    )
  }
  return (
    <iframe
      ref={frame}
      title={page.data?.title ?? t('agents.pages.loading')}
      allow={SILENT_WHILE_HIDDEN}
      sandbox="allow-scripts"
      srcDoc={html.data?.html ?? ''}
      data-testid="mixing-page-frame"
      data-page-id={id}
      data-live={onScreen && !!page.data?.live && !page.data.live.stoppedAt}
      className="min-h-0 w-full flex-1 rounded-lg border border-line bg-app"
    />
  )
}
