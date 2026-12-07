import { createFileRoute } from '@tanstack/react-router'

import { GetSongsSettingsPage } from '~/features/songs/components/settings-pages/GetSongsSettingsPage'

export const Route = createFileRoute('/settings/songs/get-songs')({
  component: GetSongsSettingsPage,
})
