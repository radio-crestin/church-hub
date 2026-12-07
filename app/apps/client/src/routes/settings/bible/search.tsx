import { createFileRoute } from '@tanstack/react-router'

import { BibleSearchSettingsPage } from '~/features/bible/components/settings-pages/BibleSearchSettingsPage'

export const Route = createFileRoute('/settings/bible/search')({
  component: BibleSearchSettingsPage,
})
