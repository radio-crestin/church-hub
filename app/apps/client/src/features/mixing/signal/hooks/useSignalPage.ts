import { useCallback, useEffect, useState } from 'react'

import { followEvents } from '~/features/church-videos/service/followEvents'
import { signalPageUrl } from '../service/signalPageUrl'
import type { SignalPageView } from '../types'

export type SignalPageState =
  | { kind: 'loading' }
  | { kind: 'expired' }
  | { kind: 'unreachable'; view: SignalPageView | null }
  | { kind: 'ready'; view: SignalPageView }

/**
 * The page's state as the computer pushes it (server-sent events: nothing is
 * polled), and the mic's level while a check listens. A dropped stream comes
 * back by itself. Once the page ends or expires the stream is closed for good.
 */
export function useSignalPage(id: string): {
  state: SignalPageState
  levelDb: number | null
  markExpired: () => void
} {
  const [state, setState] = useState<SignalPageState>({ kind: 'loading' })
  const [levelDb, setLevelDb] = useState<number | null>(null)

  useEffect(() => {
    let last: SignalPageView | null = null
    let levelTimer: ReturnType<typeof setTimeout> | undefined
    const markOver = () => setState({ kind: 'expired' })
    const stop = followEvents({
      url: signalPageUrl(id, '/events'),
      onEvent: (event, data) => {
        if (event === 'state') {
          last = (data as { view: SignalPageView }).view
          setState({ kind: 'ready', view: last })
          if (last.status !== 'active') stop()
        } else if (event === 'expired') {
          stop()
          markOver()
        } else if (event === 'level') {
          setLevelDb((data as { db: number }).db)
          // The level stops when the check stops listening: then the meter goes.
          clearTimeout(levelTimer)
          levelTimer = setTimeout(() => setLevelDb(null), 1500)
        }
      },
      onDown: () => setState({ kind: 'unreachable', view: last }),
      onGone: markOver,
    })
    return () => {
      clearTimeout(levelTimer)
      stop()
    }
  }, [id])

  const markExpired = useCallback(() => setState({ kind: 'expired' }), [])
  return { state, levelDb, markExpired }
}
