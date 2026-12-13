import { useEffect, useState } from 'react'

import { SharedSongPage } from '~/features/public-app/components/SharedSongPage'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import {
  fetchSharedSong,
  type SharedSongResult,
} from '~/features/public-app/service/sharedSong'
import { isServiceUrl } from '~/features/public-app/utils/isServiceUrl'
import { relayFetch } from '~/features/remote-access'
import { AppExitButton } from './AppExitButton'

/**
 * A song's link in the phone app (`/song/<id>?s=<service>`): the web app's
 * page of it, read from the sync service through the phone's HTTP client.
 */
export function AppSharedSongPage({
  linkId,
  serviceUrl,
}: {
  linkId: string
  serviceUrl: string | undefined
}) {
  const [result, setResult] = useState<SharedSongResult | null>(null)

  useEffect(() => {
    const service =
      serviceUrl && isServiceUrl(serviceUrl) ? serviceUrl : CURRENT_BACKEND_URL
    void fetchSharedSong(service, linkId, relayFetch).then(setResult)
  }, [linkId, serviceUrl])

  if (!result) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-app">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-fg-label" />
      </div>
    )
  }
  return (
    <SharedSongPage
      result={result}
      onOpenInApp={null}
      exitButton={<AppExitButton />}
    />
  )
}
