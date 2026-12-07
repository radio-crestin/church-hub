import { createFileRoute } from '@tanstack/react-router'

import { DeveloperSettingsOverview } from '~/features/developer-tools/components/DeveloperSettingsOverview'

export const Route = createFileRoute('/settings/developer/')({
  component: DeveloperSettingsOverview,
})
