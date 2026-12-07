import { createFileRoute } from '@tanstack/react-router'

import { BibleTranslationsSettingsPage } from '~/features/bible/components/settings-pages/BibleTranslationsSettingsPage'

export const Route = createFileRoute('/settings/bible/translations')({
  component: BibleTranslationsSettingsPage,
})
