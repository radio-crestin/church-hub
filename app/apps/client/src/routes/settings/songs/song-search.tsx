import { createFileRoute } from '@tanstack/react-router'

import { SongSearchSettingsPage } from '~/features/songs/components/settings-pages/SongSearchSettingsPage'

export const Route = createFileRoute('/settings/songs/song-search')({
  component: SongSearchSettingsPage,
})
