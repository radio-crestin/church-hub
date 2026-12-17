import { hasPcMedia } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import { musicFilesQuery } from '../hooks/useMusicFiles'
import { musicFoldersQuery } from '../hooks/useMusicFolders'
import { playlistsQuery } from '../hooks/usePlaylists'

/**
 * Music's first screen: its texts (not the shell's), the whole library
 * (the view it opens on), the recent tracks, playlists and folders. With
 * neither the church computer nor the demo's player behind the app, the
 * page says so instead (PcOnlyPageGate).
 */
export function warmMusicPage(): Promise<void> {
  const library = hasPcMedia()
    ? [
        cacheQuery(musicFilesQuery({ recent: false })),
        cacheQuery(musicFilesQuery({ recent: true })),
        cacheQuery(playlistsQuery()),
        cacheQuery(musicFoldersQuery()),
      ]
    : []
  return warmFirstScreen([i18n.loadNamespaces('music'), ...library])
}
