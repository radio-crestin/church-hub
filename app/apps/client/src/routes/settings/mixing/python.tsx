import { createFileRoute } from '@tanstack/react-router'

import { PythonSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/python')({
  component: PythonSettingsPage,
})
