import { useCallback, useEffect, useRef, useState } from 'react'

import type { ChatMessage } from '../../types'
import { mergeMessages } from '../../utils/mergeMessages'
import {
  fetchGuestMessages,
  type GuestChatServer,
  GuestLinkRefused,
  sendGuestMessage,
} from '../service/guestChatApi'

/** A guest asks for new messages this often while the page is in view. */
const POLL_MS = 2500

/**
 * The guest's room, live: its messages asked for every few seconds (a
 * guest gets no WebSocket), and sending under the guest's name. `refused`
 * once the link no longer stands.
 */
export function useGuestChat(server: GuestChatServer, name: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isError, setError] = useState(false)
  const [refused, setRefused] = useState(false)
  const [isSending, setSending] = useState(false)
  const known = useRef<ChatMessage[]>([])

  const keep = useCallback((next: ChatMessage[]) => {
    known.current = next
    setMessages(next)
  }, [])

  const failed = useCallback((error: unknown) => {
    if (error instanceof GuestLinkRefused) setRefused(true)
    else setError(true)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const page = await fetchGuestMessages(
        server,
        known.current.at(-1)?.id ?? 0,
      )
      keep(mergeMessages(known.current, page))
      setError(false)
    } catch (error) {
      failed(error)
    }
  }, [server, keep, failed])

  useEffect(() => {
    if (refused) return
    void refresh()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [refresh, refused])

  const send = async (text: string) => {
    setSending(true)
    try {
      const message = await sendGuestMessage(server, name, text)
      keep(
        mergeMessages(known.current, {
          data: [message],
          oldestId: known.current[0]?.id ?? message.id,
        }),
      )
    } catch (error) {
      if (error instanceof GuestLinkRefused) setRefused(true)
      throw error
    } finally {
      setSending(false)
    }
  }

  return { messages, isError, refused, isSending, send }
}
