import type { ErrorComponentProps } from '@tanstack/react-router'
import {
  ErrorComponent,
  Link,
  rootRouteId,
  useMatch,
  useRouter,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { getCurrentRoute } from '~/features/analytics/utils/currentRoute'
import { captureError } from '~/utils/error-handler'

export default function DefaultCatchBoundary({ error }: ErrorComponentProps) {
  const { t } = useTranslation('common')
  const router = useRouter()
  const isRoot = useMatch({
    strict: false,
    select: (state) => state.id === rootRouteId,
  })

  useEffect(() => {
    if (error) {
      // captureError fans out to PostHog + the console logger + the on-disk
      // server log (via /api/client-errors), so a route render crash is
      // recorded everywhere instead of PostHog-only.
      captureError(error, {
        source: 'react-router-boundary',
        component: 'DefaultCatchBoundary',
        // Its pattern (`/songs/$songId`), never the address: ids, a
        // church's name, a link's secret stay out.
        route: getCurrentRoute(),
      })
    }
  }, [error, router.state.location.pathname])

  return (
    <div className="min-w-0 flex-1 p-4 flex flex-col items-center justify-center gap-6">
      <ErrorComponent error={error} />
      <div className="flex gap-2 items-center flex-wrap">
        <button
          onClick={() => {
            router.invalidate()
          }}
          className="inline-flex h-8 items-center px-3 bg-field hover:bg-hover rounded-lg text-sm font-medium text-fg transition-colors"
        >
          {t('buttons.retry')}
        </button>
        {isRoot ? (
          <Link
            to="/present"
            className="inline-flex h-8 items-center px-3 bg-field hover:bg-hover rounded-lg text-sm font-medium text-fg transition-colors"
          >
            {t('buttons.startOver')}
          </Link>
        ) : (
          <Link
            to="/present"
            className="inline-flex h-8 items-center px-3 bg-field hover:bg-hover rounded-lg text-sm font-medium text-fg transition-colors"
            onClick={(e) => {
              e.preventDefault()
              window.history.back()
            }}
          >
            {t('buttons.goBack')}
          </Link>
        )}
      </div>
    </div>
  )
}
