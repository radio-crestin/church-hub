import { createFileRoute } from '@tanstack/react-router'

import { EquipmentSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/equipment')({
  component: EquipmentSettingsPage,
})
