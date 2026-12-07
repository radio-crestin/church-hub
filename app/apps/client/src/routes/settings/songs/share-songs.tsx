import { createFileRoute } from '@tanstack/react-router'

import { ShareSongsSettingsPage } from '~/features/songs/components/settings-pages/ShareSongsSettingsPage'

export const Route = createFileRoute('/settings/songs/share-songs')({
  component: ShareSongsSettingsPage,
})
