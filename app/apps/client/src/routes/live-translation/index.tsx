import { createFileRoute } from '@tanstack/react-router'

import { LiveTranslationPage } from '../../features/live-translation'
import { warmLiveTranslationPage } from '../../features/live-translation/loaders/warmLiveTranslationPage'
import { BUILTIN_ITEMS } from '../../features/sidebar-config'
import { PagePermissionGuard } from '../../ui/PagePermissionGuard'

function GuardedLiveTranslationPage() {
  return (
    <PagePermissionGuard permission={BUILTIN_ITEMS.live_translation.permission}>
      <LiveTranslationPage />
    </PagePermissionGuard>
  )
}

export const Route = createFileRoute('/live-translation/')({
  component: GuardedLiveTranslationPage,
  loader: () => warmLiveTranslationPage(),
})
