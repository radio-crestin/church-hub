import { createFileRoute } from '@tanstack/react-router'

import { YourSongsSettingsPage } from '~/features/songs/components/settings-pages/YourSongsSettingsPage'

export const Route = createFileRoute('/settings/songs/your-songs')({
  component: YourSongsSettingsPage,
})
