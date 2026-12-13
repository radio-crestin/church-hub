import { createFileRoute } from '@tanstack/react-router'

import { AppSharedSongPage } from '~/features/app-links/components/AppSharedSongPage'

/** A song's link, opened in the phone app (features/app-links). */
export const Route = createFileRoute('/song/$linkId')({
  validateSearch: (search: Record<string, unknown>): { s?: string } =>
    typeof search.s === 'string' ? { s: search.s } : {},
  component: SharedSongRoute,
})

function SharedSongRoute() {
  const { linkId } = Route.useParams()
  const { s } = Route.useSearch()
  return <AppSharedSongPage linkId={linkId} serviceUrl={s} />
}
