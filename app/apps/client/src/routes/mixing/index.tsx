import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import type { MixingView, SetupSection } from '~/features/mixing/types'
import { isMixingView } from '~/features/mixing/utils/isMixingView'
import { isSetupSection } from '~/features/mixing/utils/isSetupSection'
import {
  layerFromParam,
  layerToParam,
} from '~/features/mixing/utils/layerParam'

interface MixingSearch {
  view?: MixingView
  /** The mix open in the Service view: `default`, `scene:<name>`, `song:<id>`. */
  layer?: string
  /** Setup's open section. */
  section?: SetupSection
}

export const Route = createFileRoute('/mixing/')({
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    ...(isMixingView(search.view) ? { view: search.view } : {}),
    ...(layerFromParam(search.layer) ? { layer: String(search.layer) } : {}),
    ...(isSetupSection(search.section) ? { section: search.section } : {}),
  }),
  component: MixingRoute,
})

function MixingRoute() {
  const { view = 'service', layer, section } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      view={view}
      layer={layerFromParam(layer)}
      section={section}
      onNavigate={(next, options = {}) =>
        navigate({
          search: {
            ...(next === 'service' ? {} : { view: next }),
            ...(options.layer ? { layer: layerToParam(options.layer) } : {}),
            ...(next === 'settings' && options.section
              ? { section: options.section }
              : {}),
          },
        })
      }
    />
  )
}
