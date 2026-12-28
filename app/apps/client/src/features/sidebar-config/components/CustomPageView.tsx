import { Navigate } from '@tanstack/react-router'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { BrowserCustomPage } from './BrowserCustomPage'
import { PhoneCustomPage } from './PhoneCustomPage'
import { useSidebarConfig } from '../hooks/useSidebarConfig'
import {
  hideCurrentWebview,
  showCustomPageWebview,
} from '../service/webviewManager'
import type { CustomPageMenuItem } from '../types'
import { FRAME_ALLOW } from '../utils/frameAllow'
import { frameSandbox } from '../utils/frameSandbox'
import { hasPageWebviews } from '../utils/hasPageWebviews'
import { isHiddenOnPhone } from '../utils/isHiddenOnPhone'
import { transformToEmbedUrl } from '../utils/transformEmbedUrl'
import { isWebPageUrl } from '../utils/webPageUrl'

interface CustomPageViewProps {
  pageId: string
}

/**
 * Component that renders a custom page embedded full-screen
 * In the desktop app (default): Uses a WebviewWindow that appears over the main window
 * With useIframeEmbedding: Uses iframe (works for YouTube embed URLs, may fail for sites with X-Frame-Options)
 * In a browser: BrowserCustomPage (an iframe, or a new tab for sites that refuse frames)
 * In the phone app: PhoneCustomPage (an iframe, or the phone's browser); one it
 * leaves out (WhatsApp Web) goes to the start page
 */
export function CustomPageView({ pageId }: CustomPageViewProps) {
  const { t } = useTranslation('settings')
  const { config, isLoading } = useSidebarConfig()
  const [isWebviewLoading, setIsWebviewLoading] = useState(true)
  const [webviewError, setWebviewError] = useState<string | null>(null)
  const [hasWebviews] = useState(hasPageWebviews)

  // Find the custom page
  const page = config?.items.find(
    (item) => item.id === pageId && item.type === 'custom',
  ) as CustomPageMenuItem | undefined

  // Only a web page is ever shown: a javascript: or data: URL would run here
  const isWebPage = page ? isWebPageUrl(page.url) : false

  // Transform URL if needed (e.g., YouTube watch URL → embed URL)
  const embedUrl = useMemo(
    () => (page?.url ? transformToEmbedUrl(page.url) : null),
    [page?.url],
  )

  // Determine if we should use iframe (either no webviews here, or user opted for iframe embedding)
  const shouldUseIframe = !hasWebviews || page?.useIframeEmbedding

  // Reset loading state when pageId changes
  useEffectOnChange(() => {
    setIsWebviewLoading(true)
    setWebviewError(null)
  }, [pageId])

  // Hide webview when switching to iframe mode or when component unmounts
  useEffect(() => {
    if (shouldUseIframe && hasWebviews) {
      // If we're using iframe in Tauri, make sure any webview is hidden
      hideCurrentWebview()
    }
  }, [shouldUseIframe, hasWebviews, pageId])

  // Create/show webview in Tauri (only if not using iframe)
  useEffect(() => {
    if (!page || !isWebPage || !hasWebviews || shouldUseIframe) {
      if (!shouldUseIframe) {
        setIsWebviewLoading(false)
      }
      return
    }

    const initWebview = async () => {
      try {
        await showCustomPageWebview(page.id, page.url)
        setIsWebviewLoading(false)
        setWebviewError(null)
      } catch (error) {
        setWebviewError(String(error))
        setIsWebviewLoading(false)
      }
    }

    // Small delay to ensure component is mounted and any previous webview is hidden
    const timeoutId = setTimeout(initWebview, 150)

    return () => {
      clearTimeout(timeoutId)
    }
  }, [page?.id, page?.url, isWebPage, hasWebviews, shouldUseIframe])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2
          strokeWidth={1.5}
          className="w-8 h-8 animate-spin text-fg-hint"
        />
      </div>
    )
  }

  if (!page) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <AlertCircle strokeWidth={1.5} className="w-12 h-12 text-fg-hint" />
        <p className="text-fg-label">
          {t('sections.sidebar.pageNotFound', {
            defaultValue: 'Page not found',
          })}
        </p>
      </div>
    )
  }

  if (isHiddenOnPhone(page)) return <Navigate to="/" replace />

  if (!isWebPage) {
    return (
      <div
        data-testid="custom-page-not-web"
        className="flex flex-col items-center justify-center h-full gap-4"
      >
        <AlertCircle strokeWidth={1.5} className="w-12 h-12 text-fg-hint" />
        <p className="text-fg-label">{t('sections.sidebar.notWebPage')}</p>
      </div>
    )
  }

  if (isMobile()) return <PhoneCustomPage page={page} />
  if (!hasWebviews) return <BrowserCustomPage page={page} />

  // In Tauri, the user opted for iframe embedding
  if (shouldUseIframe) {
    return (
      <div className="-m-4 md:-m-6 h-[calc(100%+2rem)] md:h-[calc(100%+3rem)] flex flex-col">
        <iframe
          src={embedUrl ?? page.url}
          title={page.title}
          className="flex-1 w-full border-0"
          sandbox={frameSandbox(page.url)}
          allow={FRAME_ALLOW}
        />
      </div>
    )
  }

  // In Tauri with webview mode - show loading/error state
  // Once loaded, we render nothing - the webview covers the window
  if (!isWebviewLoading && !webviewError) {
    return null
  }

  return (
    <div className="-m-4 md:-m-6 h-[calc(100%+2rem)] md:h-[calc(100%+3rem)] flex flex-col">
      <div className="flex-1 relative bg-panel">
        {/* Loading overlay */}
        {isWebviewLoading && !webviewError && (
          <div className="absolute inset-0 flex items-center justify-center bg-field z-10">
            <div className="flex flex-col items-center gap-3">
              <Loader2
                strokeWidth={1.5}
                className="w-8 h-8 animate-spin text-fg-hint"
              />
              <p className="text-sm text-fg-hint">
                {t('sections.sidebar.loadingPage', {
                  defaultValue: 'Loading page...',
                })}
              </p>
            </div>
          </div>
        )}

        {/* Error state */}
        {webviewError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-field gap-4 p-8">
            <AlertCircle strokeWidth={1.5} className="w-12 h-12 text-danger" />
            <div className="text-center max-w-md">
              <p className="text-fg font-medium mb-2">
                {t('sections.sidebar.loadError', {
                  defaultValue: 'Failed to load page',
                })}
              </p>
              <p className="text-sm text-fg-label">{webviewError}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
