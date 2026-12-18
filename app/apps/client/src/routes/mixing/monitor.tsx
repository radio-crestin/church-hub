import { createFileRoute } from '@tanstack/react-router'

import { MonitorAudioPage } from '~/features/mixing/monitor/components/MonitorAudioPage'

interface MonitorSearch {
  /** The computer's audio device the console's USB comes in on; found by itself when left out. */
  device?: string
}

/** Monitor audio: a mix from the console heard live on this phone or computer (features/mixing/monitor). */
export const Route = createFileRoute('/mixing/monitor')({
  validateSearch: (search: Record<string, unknown>): MonitorSearch =>
    typeof search.device === 'string' && search.device
      ? { device: search.device }
      : {},
  component: MonitorRoute,
})

function MonitorRoute() {
  const { device } = Route.useSearch()
  return <MonitorAudioPage audioDevice={device} />
}
