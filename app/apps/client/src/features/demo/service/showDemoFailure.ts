import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { captureError } from '~/utils/error-handler'

/** A demo that couldn't start: reported, and said on the loading page with "Try again". */
export function showDemoFailure(error: unknown): void {
  captureError(error, { source: 'startup', component: 'demo' })
  setLoadingError(
    startupText('errorWebStart'),
    startupText('retryHint'),
    { label: startupText('retry'), onClick: () => window.location.reload() },
    error instanceof Error ? error.message : undefined,
  )
}
