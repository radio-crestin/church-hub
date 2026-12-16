import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import { warmMixingPage } from '~/features/mixing/loaders/warmMixingPage'
import type { MixingTab } from '~/features/mixing/types'
import { isMixingTab } from '~/features/mixing/utils/isMixingTab'
import {
  layerFromParam,
  layerToParam,
} from '~/features/mixing/utils/layerParam'

interface MixingSearch {
  tab?: MixingTab
  /** The Mixes tab's layer: `default`, `scene:<name>`, `song:<id>`. */
  layer?: string
}

export const Route = createFileRoute('/mixing/')({
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    ...(isMixingTab(search.tab) ? { tab: search.tab } : {}),
    ...(layerFromParam(search.layer) ? { layer: String(search.layer) } : {}),
  }),
  component: MixingRoute,
  loader: () => warmMixingPage(),
})

function MixingRoute() {
  const { tab = 'service', layer } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      tab={tab}
      layer={layerFromParam(layer)}
      onNavigate={(next, nextLayer) =>
        navigate({
          search: {
            ...(next === 'service' ? {} : { tab: next }),
            ...(nextLayer ? { layer: layerToParam(nextLayer) } : {}),
          },
        })
      }
    />
  )
}
