import { useCallback, useEffect, useRef, useState } from 'react'

import { ConversationViewer } from './ConversationViewer'
import type {
  ConversationControl,
  ConversationItem,
  ConversationRequest,
} from './types'

export interface ConversationState {
  items: ConversationItem[]
  busy: boolean
  /** May write; null until the server says. */
  canInput: boolean | null
  running: boolean
  connected: boolean
  /** It went away (closed), or this person may not watch it. */
  gone: 'closed' | 'refused' | null
  /** The server refused what was sent (watching only, a prompt already answered). */
  refused: boolean
}

const INITIAL: ConversationState = {
  items: [],
  busy: false,
  canInput: null,
  running: true,
  connected: false,
  gone: null,
  refused: false,
}

function reduce(
  state: ConversationState,
  message: ConversationControl,
): ConversationState {
  switch (message.t) {
    case 'conversation':
      return {
        ...state,
        items: message.items,
        busy: message.busy,
        canInput: message.canInput,
        running: message.running,
        refused: false,
      }
    case 'item': {
      const at = state.items.findIndex((item) => item.id === message.item.id)
      const items =
        at < 0
          ? [...state.items, message.item]
          : state.items.map((item, i) => (i === at ? message.item : item))
      return { ...state, items }
    }
    case 'delta': {
      const at = state.items.findIndex((item) => item.id === message.id)
      const item = state.items[at]
      if (item?.kind !== 'text') {
        const added = {
          id: message.id,
          kind: 'text' as const,
          text: message.text,
        }
        return { ...state, items: [...state.items, added] }
      }
      const items = [...state.items]
      items[at] = { ...item, text: item.text + message.text }
      return { ...state, items }
    }
    case 'busy':
      return { ...state, busy: message.busy }
    case 'exit':
      return { ...state, running: false, busy: false }
    case 'error':
      return { ...state, refused: true }
    default:
      return state
  }
}

/** A session's conversation, attached while `visible`: its items, whether a turn runs, and how to say, answer and stop. */
export function useConversation(id: string, visible: boolean) {
  const [state, setState] = useState<ConversationState>(INITIAL)
  const viewer = useRef<ConversationViewer | null>(null)

  useEffect(() => {
    if (!visible) return
    const current = new ConversationViewer(
      id,
      (message) => setState((previous) => reduce(previous, message)),
      (connected) => setState((previous) => ({ ...previous, connected })),
      (gone) => setState((previous) => ({ ...previous, gone })),
    )
    viewer.current = current
    return () => {
      current.close()
      viewer.current = null
      // Its page back from hidden, it connects again first.
      setState((previous) => ({ ...previous, connected: false }))
    }
  }, [id, visible])

  /** Whether it left: not while it (re)connects. */
  const send = useCallback(
    (request: ConversationRequest) => viewer.current?.send(request) ?? false,
    [],
  )

  return { state, send }
}
