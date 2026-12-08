import { createFileRoute } from '@tanstack/react-router'

import { ShareScreenWindow } from '~/features/shared-screens'

/** The share panel popped out of its dialog, in a window of its own. */
export const Route = createFileRoute('/share-screen/$screenId')({
  component: ShareScreenPage,
})

function ShareScreenPage() {
  const { screenId } = Route.useParams()
  const navigate = Route.useNavigate()
  return (
    <ShareScreenWindow
      screenId={Number(screenId)}
      onScreenChange={(id) =>
        void navigate({ params: { screenId: String(id) }, search: true })
      }
    />
  )
}
