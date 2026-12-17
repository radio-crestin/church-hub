import { createFileRoute } from '@tanstack/react-router'

import { warmGalleryPage } from '~/features/background-media/loaders/warmGalleryPage'
import { GalleryPage } from '~/features/gallery'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

export const Route = createFileRoute('/gallery/')({
  component: GalleryRoute,
  loader: () => warmGalleryPage(),
})

function GalleryRoute() {
  return (
    <PagePermissionGuard permission="displays.view">
      <GalleryPage />
    </PagePermissionGuard>
  )
}
