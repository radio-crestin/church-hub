import { createFileRoute } from '@tanstack/react-router'

import { BibleSettingsOverview } from '~/features/bible/components/settings-pages/BibleSettingsOverview'

export const Route = createFileRoute('/settings/bible/')({
  component: BibleSettingsOverview,
})
