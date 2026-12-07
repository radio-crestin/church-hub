import { createFileRoute } from '@tanstack/react-router'

import { ApiSettingsPage } from '~/features/developer-tools/components/ApiSettingsPage'

export const Route = createFileRoute('/settings/developer/api')({
  component: ApiSettingsPage,
})
