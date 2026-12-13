import { useCallback, useRef, useState } from 'react'

import type { PresentationState } from '~/features/presentation'

/**
 * What the page does with a state the server reports:
 * - `wait`: one of its own verses is still on its way, judge it once it lands;
 * - `stay`: the page's own verse, or one its newer verse replaced;
 * - `follow`: the screen moved somewhere the page did not send it.
 */
export type ServerStateVerdict = 'wait' | 'stay' | 'follow'

interface LandedSend {
  updatedAt: number
  sendNumber: number
}

/**
 * Tells the verses the Bible page put on screen itself from moves made
 * elsewhere: another device, the phone remote, or the server stepping into the
 * next chapter.
 *
 * The page moves its cursor the moment a key is pressed and sends the verse
 * after. Every send comes back, as its answer and as the broadcast, often once
 * the cursor has already moved on; taken for a move, that late echo stepped
 * the page back a verse. The server stamps each state with a rising
 * `updatedAt`, so a state no newer than the page's newest send is its own and
 * a newer one is a move. A send's stamp is known only once it lands, so states
 * arriving before then wait.
 */
export function useOwnVerseSends() {
  const [sending, setSending] = useState(0)
  const [newest, setNewest] = useState<LandedSend | null>(null)
  const sendCountRef = useRef(0)
  const inFlightRef = useRef(new Set<Promise<PresentationState>>())

  const sendOwn = useCallback(
    async (send: () => Promise<PresentationState>) => {
      const sendNumber = ++sendCountRef.current
      setSending((count) => count + 1)
      const sent = send()
      inFlightRef.current.add(sent)
      try {
        const { updatedAt } = await sent
        setNewest((last) =>
          last && last.updatedAt >= updatedAt
            ? last
            : { updatedAt, sendNumber },
        )
      } finally {
        inFlightRef.current.delete(sent)
        setSending((count) => count - 1)
      }
    },
    [],
  )

  const judge = useCallback(
    (updatedAt: number): ServerStateVerdict => {
      if (sending > 0) return 'wait'
      if (!newest || updatedAt > newest.updatedAt) return 'follow'
      if (updatedAt < newest.updatedAt) return 'stay'
      // The server's newest is the page's, but not the verse it sent last (the
      // sends landed out of order, or the last one failed): the screen shows
      // another verse than the page, so the page goes to it.
      return newest.sendNumber === sendCountRef.current ? 'stay' : 'follow'
    },
    [sending, newest],
  )

  /** Settles once every verse the page has sent so far has landed. */
  const untilLanded = useCallback(async () => {
    await Promise.allSettled([...inFlightRef.current])
  }, [])

  return { sendOwn, judge, untilLanded }
}
