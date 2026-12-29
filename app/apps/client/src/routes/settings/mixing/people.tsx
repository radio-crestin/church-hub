import { createFileRoute } from '@tanstack/react-router'

import { PeopleSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/people')({
  component: PeopleSettingsPage,
})
