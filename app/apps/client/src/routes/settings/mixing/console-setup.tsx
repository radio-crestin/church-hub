import { createFileRoute } from '@tanstack/react-router'

import { ConsoleSetupSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/console-setup')({
  component: ConsoleSetupSettingsPage,
})
