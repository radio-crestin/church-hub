import { createFileRoute, useNavigate } from '@tanstack/react-router'
import i18n from 'i18next'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { storeYouTubeTokens } from '~/features/livestream/service'

export const Route = createFileRoute('/auth/youtube/callback')({
  validateSearch: (search: Record<string, unknown>) => ({
    state: (search.state as string) || '',
    accessToken: (search.accessToken as string) || '',
    refreshToken: (search.refreshToken as string) || '',
    expiresAt: (search.expiresAt as string) || '',
    channelId: (search.channelId as string) || '',
    channelName: (search.channelName as string) || '',
    error: (search.error as string) || '',
  }),
  component: YouTubeCallbackPage,
})

function YouTubeCallbackPage() {
  const { t } = useTranslation('livestream')
  const {
    state,
    accessToken,
    refreshToken,
    expiresAt,
    channelId,
    channelName,
    error,
  } = Route.useSearch()
  const navigate = useNavigate()
  const [status, setStatus] = useState<'processing' | 'success' | 'error'>(
    'processing',
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    async function handleCallback() {
      if (error) {
        setStatus('error')
        setErrorMessage(error)
        return
      }

      if (!accessToken || !refreshToken || !expiresAt) {
        setStatus('error')
        setErrorMessage(i18n.t('livestream:youtubeConnection.incomplete'))
        return
      }

      try {
        await storeYouTubeTokens({
          state,
          accessToken,
          refreshToken,
          expiresAt: parseInt(expiresAt, 10),
          channelId: channelId || undefined,
          channelName: channelName || undefined,
        })

        setStatus('success')

        // Go on to the YouTube settings, which start from the latest stream
        setTimeout(() => {
          navigate({ to: '/settings/livestream/youtube' })
        }, 1500)
      } catch (err) {
        setStatus('error')
        setErrorMessage(
          err instanceof Error
            ? err.message
            : i18n.t('livestream:youtubeConnection.saveFailed'),
        )
      }
    }

    handleCallback()
  }, [state, accessToken, refreshToken, expiresAt, error, navigate])

  return (
    <div className="flex min-h-screen items-center justify-center bg-app">
      <div className="text-center">
        {status === 'processing' && (
          <>
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-fg-label border-t-transparent mx-auto" />
            <p className="text-base text-fg">
              {t('youtubeConnection.connecting')}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="mb-4 text-4xl text-ok">✓</div>
            <p className="text-base text-ok">
              {t('youtubeConnection.connected')}
            </p>
            <p className="text-sm text-fg-hint mt-2">
              {t('youtubeConnection.redirecting')}
            </p>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="mb-4 text-4xl text-red-600">✗</div>
            <p className="text-base text-red-600">
              {t('youtubeConnection.failed')}
            </p>
            <p className="text-sm text-fg-hint mt-2">{errorMessage}</p>
            <button
              onClick={() => navigate({ to: '/livestream' })}
              className="mt-4 h-9 px-4 bg-primary hover:bg-indigo-700 text-sm font-medium text-white rounded-lg"
            >
              {t('settingsPages.openPage')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
