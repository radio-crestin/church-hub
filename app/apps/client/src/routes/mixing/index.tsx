import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import type { MixingView } from '~/features/mixing/types'
import { isMixingView } from '~/features/mixing/utils/isMixingView'
import {
  layerFromParam,
  layerToParam,
} from '~/features/mixing/utils/layerParam'

interface MixingSearch {
  view?: MixingView
  /** The mix open in the Service view: `default`, `scene:<name>`, `song:<id>`. */
  layer?: string
}

export const Route = createFileRoute('/mixing/')({
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    ...(isMixingView(search.view) ? { view: search.view } : {}),
    ...(layerFromParam(search.layer) ? { layer: String(search.layer) } : {}),
  }),
  component: MixingRoute,
})

function MixingRoute() {
  const { view = 'service', layer } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      view={view}
      layer={layerFromParam(layer)}
      onNavigate={(next, nextLayer) =>
        navigate({
          search: {
            ...(next === 'service' ? {} : { view: next }),
            ...(nextLayer ? { layer: layerToParam(nextLayer) } : {}),
          },
        })
      }
    />
  )
}
