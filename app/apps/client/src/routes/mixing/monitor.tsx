import { createFileRoute, redirect } from '@tanstack/react-router'

/** The address people saved and share for Monitor audio: it opens over the Mixer page. */
export const Route = createFileRoute('/mixing/monitor')({
  beforeLoad: () => {
    throw redirect({ to: '/mixing', search: { monitor: true } })
  },
})
