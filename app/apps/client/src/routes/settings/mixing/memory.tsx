import { createFileRoute } from '@tanstack/react-router'

import { AgentMemorySettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/memory')({
  component: AgentMemorySettingsPage,
})
