import { useCallback, useEffect, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { signalPageUrl } from '../service/signalPageUrl'
import type { SignalPageView } from '../types'

const logger = createLogger('mixing:signal-page')

export type SignalPageState =
  | { kind: 'loading' }
  | { kind: 'expired' }
  | { kind: 'unreachable'; view: SignalPageView | null }
  | { kind: 'ready'; view: SignalPageView }

/**
 * The page's state as the computer pushes it (server-sent events: nothing is
 * polled), and the mic's level while a check listens. A dropped stream comes
 * back by itself; an expired link is told apart by asking once. Once the
 * page ends or expires the stream is closed for good.
 */
export function useSignalPage(id: string): {
  state: SignalPageState
  levelDb: number | null
  markExpired: () => void
} {
  const [state, setState] = useState<SignalPageState>({ kind: 'loading' })
  const [levelDb, setLevelDb] = useState<number | null>(null)

  useEffect(() => {
    const source = new EventSource(signalPageUrl(id, '/events'))
    let last: SignalPageView | null = null
    let levelTimer: ReturnType<typeof setTimeout> | undefined
    source.addEventListener('state', (event) => {
      last = (
        JSON.parse((event as MessageEvent).data) as { view: SignalPageView }
      ).view
      setState({ kind: 'ready', view: last })
      if (last.status !== 'active') source.close()
    })
    source.addEventListener('expired', () => {
      source.close()
      setState({ kind: 'expired' })
    })
    source.addEventListener('level', (event) => {
      setLevelDb(
        (JSON.parse((event as MessageEvent).data) as { db: number }).db,
      )
      // The level stops when the check stops listening: then the meter goes.
      clearTimeout(levelTimer)
      levelTimer = setTimeout(() => setLevelDb(null), 1500)
    })
    source.onerror = () => {
      fetch(signalPageUrl(id), { cache: 'no-store' })
        .then((response) => {
          if (response.status === 404) {
            source.close()
            setState({ kind: 'expired' })
          } else setState({ kind: 'unreachable', view: last })
        })
        .catch((error) => {
          logger.debug('The computer is out of reach', error)
          setState({ kind: 'unreachable', view: last })
        })
    }
    return () => {
      clearTimeout(levelTimer)
      source.close()
    }
  }, [id])

  const markExpired = useCallback(() => setState({ kind: 'expired' }), [])
  return { state, levelDb, markExpired }
}
