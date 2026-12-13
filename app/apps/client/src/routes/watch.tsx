import { createFileRoute } from '@tanstack/react-router'

import { AppWatchPage } from '~/features/app-links/components/AppWatchPage'

/** A shared screen's link, opened in the phone app (features/app-links). */
export const Route = createFileRoute('/watch')({
  component: AppWatchPage,
})
