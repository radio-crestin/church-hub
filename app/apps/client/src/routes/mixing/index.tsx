import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import type { MixingTab } from '~/features/mixing/types'
import { isMixingTab } from '~/features/mixing/utils/isMixingTab'

export const Route = createFileRoute('/mixing/')({
  validateSearch: (search: Record<string, unknown>): { tab?: MixingTab } =>
    isMixingTab(search.tab) ? { tab: search.tab } : {},
  component: MixingRoute,
})

function MixingRoute() {
  const { tab = 'service' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      tab={tab}
      onTabChange={(next) =>
        navigate({ search: next === 'service' ? {} : { tab: next } })
      }
    />
  )
}
