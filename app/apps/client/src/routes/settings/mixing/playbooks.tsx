import { createFileRoute } from '@tanstack/react-router'

import { PlaybooksSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/playbooks')({
  component: PlaybooksSettingsPage,
})
