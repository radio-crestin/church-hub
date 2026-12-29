import { createFileRoute } from '@tanstack/react-router'

import { EffectsSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/effects')({
  component: EffectsSettingsPage,
})
