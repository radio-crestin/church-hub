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
  // Each key is set, to undefined when it isn't valid: a key left out would
  // keep the raw value the router parsed (an old `view=changes` link).
  validateSearch: (search: Record<string, unknown>): MixingSearch =>
    // Rooms was a view; it is a section of Settings now.
    search.view === 'rooms'
      ? { view: 'settings', layer: undefined, section: 'rooms' }
      : {
          view: isMixingView(search.view) ? search.view : undefined,
          layer: layerFromParam(search.layer)
            ? String(search.layer)
            : undefined,
          section: isSetupSection(search.section) ? search.section : undefined,
        },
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
