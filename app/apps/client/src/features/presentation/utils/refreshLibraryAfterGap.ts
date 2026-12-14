import type { QueryClient } from '@tanstack/react-query'

/**
 * The lists the socket keeps fresh (`song_updated`, `sync_applied`,
 * `mixing_changed`), so they
 * may be kept a while (useSongsInfinite): after the socket was down, a change
 * made in that gap was announced to nobody here, so they load again when
 * shown.
 */
const KEPT_FRESH_BY_THE_SOCKET = [
  ['songs'],
  ['song'],
  ['schedules'],
  ['schedule'],
  ['mixing'],
]

export function refreshLibraryAfterGap(queryClient: QueryClient): void {
  for (const queryKey of KEPT_FRESH_BY_THE_SOCKET) {
    void queryClient.invalidateQueries({ queryKey })
  }
}
