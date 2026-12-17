import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState } from 'react'

import { LIVESTREAM_STATUS_KEY } from '~/features/livestream/utils/applyLivestreamMessage'
import { screensQueryKey } from '../hooks/useScreens'
import { handleServerMessage } from '../socket/handleServerMessage'
import { refreshAfterSocketGap } from '../socket/refreshAfterSocketGap'
import { ServerConnection } from '../socket/ServerConnection'
import { useSocketStatus, type WebSocketStatus } from '../socket/socketStore'
import { reloadQueries } from '../utils/reloadQueries'

type Send = (message: Record<string, unknown>) => Promise<boolean>

/**
 * Only what never changes: sending. The socket's state lives in the socket
 * store (socketStore.ts), read in parts, so a message re-renders nothing
 * but what shows it.
 */
const SendContext = createContext<Send | null>(null)

/** The window's one socket to the server, open while it is mounted. */
export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [connection] = useState(
    () =>
      new ServerConnection({
        onMessage: (message) => handleServerMessage(queryClient, message),
        onOpen: (afterGap) => {
          // The screens were loaded over HTTP before this socket listened (or
          // while it was down): a screen config saved in that gap was
          // broadcast to nobody here. The stream's status comes on open
          // again, while one runs.
          void reloadQueries(queryClient, screensQueryKey)
          queryClient.setQueryData(LIVESTREAM_STATUS_KEY, null)
          if (afterGap) refreshAfterSocketGap(queryClient)
        },
      }),
  )
  const [send] = useState<Send>(
    () => (message: Record<string, unknown>) => connection.send(message),
  )

  useEffect(() => {
    connection.start()
    return () => connection.stop()
  }, [connection])

  return <SendContext.Provider value={send}>{children}</SendContext.Provider>
}

/** Sends to the server, and the socket's status (re-renders on its change). */
export function useWebSocket(): { status: WebSocketStatus; send: Send } {
  const send = useContext(SendContext)
  if (!send) {
    throw new Error('useWebSocket must be used within a WebSocketProvider')
  }
  return { status: useSocketStatus(), send }
}
