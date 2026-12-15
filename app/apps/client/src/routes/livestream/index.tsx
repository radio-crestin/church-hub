import { createFileRoute } from '@tanstack/react-router'

import { LiveStreamPage } from '../../features/livestream'
import { warmLivestreamPage } from '../../features/livestream/loaders/warmLivestreamPage'

export const Route = createFileRoute('/livestream/')({
  component: LiveStreamPage,
  loader: () => warmLivestreamPage(),
})
