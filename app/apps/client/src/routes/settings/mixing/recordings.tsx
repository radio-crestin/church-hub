import { createFileRoute } from '@tanstack/react-router'

import { RecordingsSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/recordings')({
  component: RecordingsSettingsPage,
})
