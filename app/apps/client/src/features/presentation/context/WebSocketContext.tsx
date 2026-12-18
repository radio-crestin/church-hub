import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState } from 'react'

import { updateLivestreamSocketState } from '~/features/livestream/socket/livestreamSocketState'
import { handleServerMessage } from '../socket/handleServerMessage'
import { refreshAfterSocketGap } from '../socket/refreshAfterSocketGap'
import { ServerConnection } from '../socket/ServerConnection'
import { useSocketStatus, type WebSocketStatus } from '../socket/socketStore'
import { reloadMissedBeforeListening } from '../utils/reloadMissedBeforeListening'

type Send = (message: Record<string, unknown>) => Promise<boolean>

interface SocketActions {
  send: Send
  /** Opens the socket again as whoever is signed in now. */
  reopen: () => void
}

/**
 * Only what never changes: sending and reopening. The socket's state lives
 * in the socket store (socketStore.ts), read in parts, so a message
 * re-renders nothing but what shows it.
 */
const SocketActionsContext = createContext<SocketActions | null>(null)

/** The window's one socket to the server, open while it is mounted. */
export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [connection] = useState(
    () =>
      new ServerConnection({
        onMessage: (message) => handleServerMessage(queryClient, message),
        onOpen: (afterGap) => {
          // What only the socket announces (the screens, the chat) was
          // loaded over HTTP before it listened, or while it was down. The
          // stream's status comes on open again, while one runs.
          reloadMissedBeforeListening(queryClient)
          updateLivestreamSocketState({ livestreamStatus: null })
          if (afterGap) refreshAfterSocketGap(queryClient)
        },
      }),
  )
  const [actions] = useState<SocketActions>(() => ({
    send: (message) => connection.send(message),
    reopen: () => connection.reopen(),
  }))

  useEffect(() => {
    connection.start()
    return () => connection.stop()
  }, [connection])

  return (
    <SocketActionsContext.Provider value={actions}>
      {children}
    </SocketActionsContext.Provider>
  )
}

/**
 * Sends to the server, reopens the socket, and the socket's status
 * (re-renders on its change).
 */
export function useWebSocket(): SocketActions & { status: WebSocketStatus } {
  const actions = useContext(SocketActionsContext)
  if (!actions) {
    throw new Error('useWebSocket must be used within a WebSocketProvider')
  }
  return { ...actions, status: useSocketStatus() }
}
