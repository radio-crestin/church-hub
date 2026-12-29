import { createFileRoute } from '@tanstack/react-router'

import { MixerSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/devices/$mixerId')({
  component: MixerRoute,
})

function MixerRoute() {
  const { mixerId } = Route.useParams()
  return <MixerSettingsPage key={mixerId} mixerId={mixerId} />
}
