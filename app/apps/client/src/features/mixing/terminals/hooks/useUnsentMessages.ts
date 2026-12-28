import { useMemo, useRef, useState } from 'react'

import { useHoldUnsaved } from '~/features/app-runtime/hooks/useHoldUnsaved'
import {
  NO_MESSAGE,
  type UnsentMessage,
  type UnsentMessages,
} from '../context/UnsentMessagesContext'

/**
 * Keeps what is written to each agent until it is sent: it waits while another
 * agent or another view of Mixing shows, and closing the app asks about it.
 */
export function useUnsentMessages(): UnsentMessages {
  const messages = useRef(new Map<string, UnsentMessage>())
  const [isAny, setIsAny] = useState(false)
  useHoldUnsaved(isAny)

  return useMemo(() => {
    const kept = messages.current
    return {
      of: (id) => kept.get(id) ?? NO_MESSAGE,
      keep(id, message) {
        if (message.text.trim() || message.files.length) kept.set(id, message)
        else kept.delete(id)
        setIsAny(kept.size > 0)
      },
      keepOnly(ids) {
        for (const id of kept.keys()) if (!ids.includes(id)) kept.delete(id)
        setIsAny(kept.size > 0)
      },
    }
  }, [])
}
