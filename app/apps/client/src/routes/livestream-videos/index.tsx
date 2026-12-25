import { createFileRoute } from '@tanstack/react-router'

import { VideosPage } from '../../features/church-videos'
import { warmVideosPage } from '../../features/church-videos/loaders/warmVideosPage'
import { BUILTIN_ITEMS } from '../../features/sidebar-config'
import { PagePermissionGuard } from '../../ui/PagePermissionGuard'

function GuardedVideosPage() {
  return (
    <PagePermissionGuard permission={BUILTIN_ITEMS.videos.permission}>
      <VideosPage />
    </PagePermissionGuard>
  )
}

export const Route = createFileRoute('/livestream-videos/')({
  component: GuardedVideosPage,
  loader: () => warmVideosPage(),
})
