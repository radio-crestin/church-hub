import { createFileRoute } from '@tanstack/react-router'

import { AnalysisSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/analysis')({
  component: AnalysisSettingsPage,
})
