import { createFileRoute } from '@tanstack/react-router'

import { BiblePresentingSettingsPage } from '~/features/bible/components/settings-pages/BiblePresentingSettingsPage'

export const Route = createFileRoute('/settings/bible/presenting')({
  component: BiblePresentingSettingsPage,
})
