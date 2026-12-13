import type { LibraryManifest } from '@church-hub/song-formats'

import { ChurchSongs } from '~/features/public-app/components/ChurchSongs'
import { ChurchSongView } from '~/features/public-app/components/ChurchSongView'
import { useHistoryState } from '~/hooks/useHistoryState'
import { PUBLIC_LIBRARY } from '../service/publicLibrarySource'
import { registerPublicAppTexts } from '../service/registerPublicAppTexts'

registerPublicAppTexts()

interface OpenSong {
  manifest: LibraryManifest
  songId: string
}

/** Church Hub's public library, as the web app's church pages show theirs: searched by title, a song's words. */
export function BrowseSongs() {
  const [open, openSong, back] = useHistoryState<OpenSong | null>(
    'browseSong',
    null,
  )

  return open ? (
    <ChurchSongView
      manifestUrl={PUBLIC_LIBRARY.manifestUrl}
      manifest={open.manifest}
      songId={open.songId}
      churchName={PUBLIC_LIBRARY.name}
      onBack={back}
    />
  ) : (
    <ChurchSongs
      source={PUBLIC_LIBRARY}
      onOpen={(manifest, songId) => openSong({ manifest, songId })}
    />
  )
}
