import { useEffect, useState } from 'react'

import {
  followSecretPage,
  type SecretPageContent,
} from '../service/followSecretPage'

export type SecretPage =
  | { state: 'loading' | 'offline' | 'gone'; content: null }
  | { state: 'found'; content: SecretPageContent }

const found = (content: SecretPageContent): SecretPage => ({
  state: 'found',
  content,
})

/** The church's videos behind its secret link, each new one as it is pushed. */
export function useSecretPage(service: string, token: string): SecretPage {
  const [page, setPage] = useState<SecretPage>({
    state: 'loading',
    content: null,
  })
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
  return page
}
