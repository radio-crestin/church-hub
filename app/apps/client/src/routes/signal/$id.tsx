import { createFileRoute } from '@tanstack/react-router'

import { SignalPage } from '~/features/mixing/signal/components/SignalPage'

/** The phone test-signal page, opened by its link on the church network (features/mixing/signal). */
export const Route = createFileRoute('/signal/$id')({
  component: SignalRoute,
})

function SignalRoute() {
  const { id } = Route.useParams()
  return <SignalPage id={id} />
}
