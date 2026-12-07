import { createFileRoute } from '@tanstack/react-router'

import { DebuggingSettingsPage } from '~/features/developer-tools/components/DebuggingSettingsPage'

export const Route = createFileRoute('/settings/developer/debugging')({
  component: DebuggingSettingsPage,
})
