import { createFileRoute } from '@tanstack/react-router'

import { DatabaseSettingsPage } from '~/features/developer-tools/components/DatabaseSettingsPage'

export const Route = createFileRoute('/settings/developer/database')({
  component: DatabaseSettingsPage,
})
