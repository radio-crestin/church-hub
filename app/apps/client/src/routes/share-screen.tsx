import { createFileRoute } from '@tanstack/react-router'

import { type ShareStart, ShareWindow } from '~/features/shared-links'

/** "Share" popped out of its dialog, in a window of its own, where it was. */
export const Route = createFileRoute('/share-screen')({
  component: ShareScreenPage,
  validateSearch: (search: Record<string, unknown>): ShareStart => {
    const kind =
      search.kind === 'screen' || search.kind === 'access'
        ? search.kind
        : undefined
    const screenId = Number(search.screen)
    const account =
      search.account === 'public' || search.account === 'worship_team'
        ? search.account
        : undefined
    return {
      ...(kind && { kind }),
      ...(Number.isInteger(screenId) && screenId > 0 && { screenId }),
      ...(account && { account }),
    }
  },
})

function ShareScreenPage() {
  return <ShareWindow start={Route.useSearch()} />
}
