import { createFileRoute } from '@tanstack/react-router'

import { AppJoinPage } from '~/features/phone-join/components/AppJoinPage'

/** An invite, opened in the phone app (features/phone-join). */
export const Route = createFileRoute('/join')({
  validateSearch: (search: Record<string, unknown>): { church?: string } =>
    typeof search.church === 'string' ? { church: search.church } : {},
  component: JoinRoute,
})

function JoinRoute() {
  const { church } = Route.useSearch()
  return <AppJoinPage slug={church ?? null} />
}
