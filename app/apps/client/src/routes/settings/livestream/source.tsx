import { createFileRoute } from '@tanstack/react-router'

import { StreamSourcePage } from '~/features/livestream'

export const Route = createFileRoute('/settings/livestream/source')({
  component: StreamSourcePage,
})
