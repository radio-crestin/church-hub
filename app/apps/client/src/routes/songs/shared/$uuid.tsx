import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Navigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { findSharedSong } from '~/features/song-links'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

const LOOK_AGAIN_MS = 2000
const LOOKS_BEFORE_GIVING_UP = 30

export const Route = createFileRoute('/songs/shared/$uuid')({
  component: SharedSongRedirect,
})

/**
 * A song's link opened on a device of its church (T-177): the church's own
 * copy of the song, by its uuid. A library still syncing gets it in a few
 * seconds, so the page keeps looking for a while before saying the song is
 * not on the device.
 */
function SharedSongRedirect() {
  const { uuid } = Route.useParams()
  const { t } = useTranslation('songLibrary')
  const found = useQuery({
    queryKey: ['song-links', 'by-uuid', uuid],
    queryFn: () => findSharedSong(uuid),
    retry: false,
    refetchInterval: (query) => (query.state.data ? false : LOOK_AGAIN_MS),
  })
  const gaveUp =
    found.isError && found.errorUpdateCount >= LOOKS_BEFORE_GIVING_UP
  if (found.data) {
    return (
      <Navigate
        to="/songs/$songId"
        params={{ songId: String(found.data.songId) }}
        replace
      />
    )
  }
  return (
    <PagePermissionGuard permission="songs.view">
      <p className="p-6 text-sm text-fg-hint">
        {gaveUp ? t('link.notOnDevice') : t('link.opening')}
      </p>
    </PagePermissionGuard>
  )
}
