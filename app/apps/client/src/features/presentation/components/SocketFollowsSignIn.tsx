import { useEffect, useRef } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { useWebSocketContext } from '../context/WebSocketContext'

/**
 * Opens the server's socket again when another account signs in here (or
 * signs out): a socket is who opened it, and the server checks its
 * commands against that account.
 */
export function SocketFollowsSignIn() {
  const { userId, isLoading } = usePermissions()
  const { reopen } = useWebSocketContext()
  const signedIn = useRef<number | null | undefined>(undefined)

  useEffect(() => {
    if (isLoading) return
    const previous = signedIn.current
    signedIn.current = userId
    if (previous !== undefined && previous !== userId) void reopen()
  }, [userId, isLoading, reopen])

  return null
}
