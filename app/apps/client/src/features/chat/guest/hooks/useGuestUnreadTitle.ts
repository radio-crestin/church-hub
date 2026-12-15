import { useEffect, useRef, useState } from 'react'

import type { ChatMessage } from '../../types'

/**
 * A guest's counter, in their page's title ("(2) Youth"): the messages from
 * others that came while the page was out of view; back in view, none.
 */
export function useGuestUnreadTitle(
  messages: ChatMessage[],
  isMine: (message: ChatMessage) => boolean,
  roomName: string,
): void {
  const [unread, setUnread] = useState(0)
  const seenId = useRef<number | null>(null)
  const lastId = messages.at(-1)?.id ?? 0

  useEffect(() => {
    const visible = document.visibilityState === 'visible'
    if (seenId.current === null || visible) {
      seenId.current = lastId
      setUnread(0)
      return
    }
    const seen = seenId.current
    setUnread(messages.filter((m) => m.id > seen && !isMine(m)).length)
  }, [messages, isMine, lastId])

  useEffect(() => {
    const seeAll = () => {
      if (document.visibilityState !== 'visible') return
      seenId.current = lastId
      setUnread(0)
    }
    document.addEventListener('visibilitychange', seeAll)
    return () => document.removeEventListener('visibilitychange', seeAll)
  }, [lastId])

  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) ${roomName}` : roomName
  }, [unread, roomName])
}
