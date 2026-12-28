import { createFileRoute, redirect } from '@tanstack/react-router'

/** Its settings are on Listening and analysis now: a saved link goes there. */
export const Route = createFileRoute('/settings/mixing/hearing')({
  beforeLoad: () => {
    throw redirect({ to: '/settings/mixing/analysis', replace: true })
  },
})
