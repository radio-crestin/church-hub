import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { useSocketConnected } from '~/features/presentation/socket/socketStore'
import { useSongUpdates } from '~/features/song-discovery/hooks/useSongUpdates'
import { usePermissions } from '~/provider/permissions-provider'
import { NOTIFICATION_PERMISSION } from '../notificationPermission'
import {
  type AppNotification,
  deleteAllNotifications,
  deleteNotification,
  listNotifications,
  markNotificationRead,
  markNotificationsRead,
  NOTIFICATIONS_QUERY_KEY,
} from '../service/notificationsApi'

/** Often while the song sources are checked (each source adds to it). */
const RUNNING_POLL_MS = 3000
/** While the socket is down; open, it says when they change. */
const IDLE_POLL_MS = 60_000

/**
 * The notifications history, with which are unread: of the kinds the
 * account may act on (the server lists only those too).
 */
export function useNotificationHistory() {
  const queryClient = useQueryClient()
  const { hasPermission } = usePermissions()
  const { isRunning } = useSongUpdates()
  const socketConnected = useSocketConnected()
  const query = useQuery<AppNotification[]>({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: listNotifications,
    // Each change is pushed (notifications_changed)
    refetchInterval: isRunning
      ? RUNNING_POLL_MS
      : socketConnected
        ? false
        : IDLE_POLL_MS,
  })
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY })

  // A finished check may have added one after the last poll, and songs.
  const wasRunning = useRef(isRunning)
  useEffect(() => {
    if (wasRunning.current && !isRunning) {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: ['songs'] })
    }
    wasRunning.current = isRunning
  }, [isRunning, queryClient])

  // Read only on the user's say: a click on one, or "Mark all as read".
  const { mutate: markAllRead } = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: refresh,
  })
  const { mutate: markRead } = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: refresh,
  })
  const { mutate: remove } = useMutation({
    mutationFn: deleteNotification,
    onSuccess: refresh,
  })
  const { mutate: removeAll } = useMutation({
    mutationFn: deleteAllNotifications,
    onSuccess: refresh,
  })

  const notifications = (query.data ?? []).filter((n) =>
    hasPermission(NOTIFICATION_PERMISSION[n.kind]),
  )
  return {
    notifications,
    isLoading: query.isLoading,
    unreadCount: notifications.filter((n) => n.readAt === null).length,
    markAllRead,
    markRead,
    remove,
    removeAll,
  }
}
