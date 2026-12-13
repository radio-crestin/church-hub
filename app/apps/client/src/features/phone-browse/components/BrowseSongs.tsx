import { useQuery } from '@tanstack/react-query'

import { ChurchSongs } from '~/features/public-app/components/ChurchSongs'
import { ChurchSongView } from '~/features/public-app/components/ChurchSongView'
import { fetchManifest } from '~/features/public-app/service/publicLibrary'
import { useHistoryState } from '~/hooks/useHistoryState'
import { PUBLIC_LIBRARY } from '../service/publicLibrarySource'
import { registerPublicAppTexts } from '../service/registerPublicAppTexts'

registerPublicAppTexts()

const { manifestUrl } = PUBLIC_LIBRARY

/** Church Hub's public library, as the web app's church pages show theirs: searched by title, a song's words. */
export function BrowseSongs() {
  const [songId, openSong, back] = useHistoryState<string | null>(
    'browseSong',
    null,
  )
  // The list's query (ChurchSongs), shared: the open song's manifest.
  const { data: manifest } = useQuery({
    queryKey: ['public-manifest', manifestUrl],
    queryFn: () => fetchManifest(manifestUrl),
  })

  return songId && manifest ? (
    <ChurchSongView
      manifestUrl={manifestUrl}
      manifest={manifest}
      songId={songId}
      churchName={PUBLIC_LIBRARY.name}
      onBack={back}
    />
  ) : (
    <ChurchSongs
      source={PUBLIC_LIBRARY}
      onOpen={(_manifest, id) => openSong(id)}
    />
  )
}
