import { useEffect, useState } from 'react'

import { createLogger } from '~/utils/logger'
import {
  fetchOlderVideos,
  followSecretPage,
  type SecretPageContent,
} from '../service/followSecretPage'

const logger = createLogger('church-videos')

export type SecretPage =
  | { state: 'loading' | 'offline' | 'gone'; content: null }
  | { state: 'found'; content: SecretPageContent }

const found = (content: SecretPageContent): SecretPage => ({
  state: 'found',
  content,
})

/** The church's videos behind its secret link: the newest, each new one as it is pushed, older ones on request. */
export function useSecretPage(service: string, token: string) {
  const [page, setPage] = useState<SecretPage>({
    state: 'loading',
    content: null,
  })
  const [older, setOlder] = useState<'idle' | 'loading' | 'failed'>('idle')
  useEffect(() => {
    // A link cut short opens nothing; the hub needn't be asked.
    if (!token) return setPage({ state: 'gone', content: null })
    return followSecretPage(service, token, {
      onChange: (change) =>
        setPage((now) => {
          const content = change(now.content)
          return content ? found(content) : now
        }),
      onOffline: () =>
        setPage((now) =>
          now.content ? now : { state: 'offline', content: null },
        ),
      onGone: () => setPage({ state: 'gone', content: null }),
    })
  }, [service, token])

  const showOlder = async (before: number) => {
    setOlder('loading')
    try {
      const { videos, hasOlder } = await fetchOlderVideos(
        service,
        token,
        before,
      )
      setPage((now) =>
        now.content
          ? found({
              ...now.content,
              videos: [...now.content.videos, ...videos],
              hasOlder,
            })
          : now,
      )
      setOlder('idle')
    } catch (error) {
      logger.warn('No older videos', error)
      setOlder('failed')
    }
  }
  const last = page.content?.videos.at(-1)
  return {
    ...page,
    older: page.content?.hasOlder &&
      last && {
        show: () => void showOlder(last.startedAt),
        isLoading: older === 'loading',
        hasFailed: older === 'failed',
      },
  }
}
