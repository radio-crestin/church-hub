import { createFileRoute } from '@tanstack/react-router'

import { MonitorAudioPage } from '~/features/mixing/monitor/components/MonitorAudioPage'

/** Monitor audio: a mix from the console heard live on this phone or computer (features/mixing/monitor). */
export const Route = createFileRoute('/mixing/monitor')({
  component: MonitorAudioPage,
})
