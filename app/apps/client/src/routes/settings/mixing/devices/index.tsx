import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { MixersSettingsPage } from '~/features/mixing'

interface MixersSearch {
  /** The Add window is open. */
  add?: true
}

export const Route = createFileRoute('/settings/mixing/devices/')({
  validateSearch: (search: Record<string, unknown>): MixersSearch => ({
    add: search.add === true ? true : undefined,
  }),
  component: MixersRoute,
})

function MixersRoute() {
  const { add } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixersSettingsPage
      isAdding={add === true}
      onAddingChange={(isAdding) =>
        navigate({ search: isAdding ? { add: true } : {}, replace: true })
      }
    />
  )
}
