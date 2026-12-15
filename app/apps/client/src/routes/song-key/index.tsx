import { createFileRoute } from '@tanstack/react-router'

import { warmSongKeyPage } from '~/features/song-key/loaders/warmSongKeyPage'
import { SongKeyPage } from '../../features/song-key'

export const Route = createFileRoute('/song-key/')({
  component: SongKeyPage,
  loader: () => warmSongKeyPage(),
})
