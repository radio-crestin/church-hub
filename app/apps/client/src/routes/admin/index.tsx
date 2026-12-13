import { createFileRoute } from '@tanstack/react-router'

import { AdminPage } from '~/features/public-app/components/admin/AdminPage'

export const Route = createFileRoute('/admin/')({
  component: AdminPage,
})
