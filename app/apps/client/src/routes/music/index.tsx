import { createFileRoute } from '@tanstack/react-router'

import { MusicPage } from '../../features/music'
import { warmMusicPage } from '../../features/music/loaders/warmMusicPage'

export const Route = createFileRoute('/music/')({
  component: MusicPage,
  loader: () => warmMusicPage(),
})
