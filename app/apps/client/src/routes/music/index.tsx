import { createFileRoute } from '@tanstack/react-router'

import { MusicPage } from '../../features/music'
import { BUILTIN_ITEMS } from '../../features/sidebar-config'
import { PagePermissionGuard } from '../../ui/PagePermissionGuard'

function GuardedMusicPage() {
  return (
    <PagePermissionGuard permission={BUILTIN_ITEMS.music.permission}>
      <MusicPage />
    </PagePermissionGuard>
  )
}

export const Route = createFileRoute('/music/')({
  component: GuardedMusicPage,
})
