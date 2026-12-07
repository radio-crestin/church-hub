import { createFileRoute } from '@tanstack/react-router'

import { SongsSettingsOverview } from '~/features/songs/components/settings-pages/SongsSettingsOverview'

export const Route = createFileRoute('/settings/songs/')({
  component: SongsSettingsOverview,
})
