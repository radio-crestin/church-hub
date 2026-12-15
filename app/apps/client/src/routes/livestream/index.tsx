import { createFileRoute } from '@tanstack/react-router'

import { LiveStreamPage } from '../../features/livestream'
import { warmLivestreamPage } from '../../features/livestream/loaders/warmLivestreamPage'
import { BUILTIN_ITEMS } from '../../features/sidebar-config'
import { PagePermissionGuard } from '../../ui/PagePermissionGuard'

function GuardedLiveStreamPage() {
  return (
    <PagePermissionGuard permission={BUILTIN_ITEMS.livestream.permission}>
      <LiveStreamPage />
    </PagePermissionGuard>
  )
}

export const Route = createFileRoute('/livestream/')({
  component: GuardedLiveStreamPage,
  loader: () => warmLivestreamPage(),
})
