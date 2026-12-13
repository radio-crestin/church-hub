import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { phoneServerMode } from '~/config'
import { ChurchHubLibraryScreen } from '~/features/church-hub-library'
import { SongDiscoveryScreen } from '~/features/song-discovery'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

interface DiscoverSearch {
  /** Only this source ticked at first (an opened song file, say). */
  source?: string
}

export const Route = createFileRoute('/songs/discover')({
  component: SongDiscoverPage,
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => ({
    source: typeof search.source === 'string' ? search.source : undefined,
  }),
})

function SongDiscoverPage() {
  const navigate = useNavigate()
  const { source } = Route.useSearch()

  const back = () => navigate({ to: '/songs' })
  // Discovering + importing songs is a create operation — gate on songs.create.
  // A phone with no church computer has its sources' files nowhere: it reads
  // Church Hub's library from the backend.
  return (
    <PagePermissionGuard permission="songs.create">
      {phoneServerMode() ? (
        <ChurchHubLibraryScreen onBack={back} />
      ) : (
        <SongDiscoveryScreen
          key={source ?? 'all'}
          focusSourceId={source}
          onBack={back}
        />
      )}
    </PagePermissionGuard>
  )
}
