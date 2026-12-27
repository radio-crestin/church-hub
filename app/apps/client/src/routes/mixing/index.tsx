import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import { warmMixingPage } from '~/features/mixing/loaders/warmMixingPage'
import {
  isRoutingFxPart,
  type RoutingFxPart,
} from '~/features/mixing/routing-fx/components/routingFxParts'
import type {
  MixingView,
  SetupSection,
  StreamPlace,
} from '~/features/mixing/types'
import {
  DEFAULT_MIXING_VIEW,
  isMixingView,
} from '~/features/mixing/utils/isMixingView'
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
  /** Routing & FX's open section. */
  part?: RoutingFxPart
  /** Stream's place opened full width: the broadcast mix's desk. */
  place?: StreamPlace
  /** Recordings' open recording, by its id. */
  recording?: string
}

export const Route = createFileRoute('/mixing/')({
  // Each key is set, to undefined when it isn't valid: a key left out would
  // keep the raw value the router parsed (an old `view=changes` link).
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    view: isMixingView(search.view) ? search.view : undefined,
    layer: layerFromParam(search.layer) ? String(search.layer) : undefined,
    section: isSetupSection(search.section) ? search.section : undefined,
    part: isRoutingFxPart(search.part) ? search.part : undefined,
    place:
      search.view === 'stream' && search.place === 'broadcast'
        ? 'broadcast'
        : undefined,
    recording:
      search.view === 'recordings' && typeof search.recording === 'string'
        ? search.recording
        : undefined,
  }),
  component: MixingRoute,
  loader: () => warmMixingPage(),
})

function MixingRoute() {
  const {
    view = DEFAULT_MIXING_VIEW,
    layer,
    section,
    place,
    recording,
  } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      view={view}
      layer={layerFromParam(layer)}
      section={section}
      place={place}
      recording={recording}
      onNavigate={(next, options = {}) =>
        navigate({
          search: {
            ...(next === DEFAULT_MIXING_VIEW ? {} : { view: next }),
            ...(options.layer ? { layer: layerToParam(options.layer) } : {}),
            ...(next === 'settings' && options.section
              ? { section: options.section }
              : {}),
            ...(next === 'stream' && options.place
              ? { place: options.place }
              : {}),
            ...(next === 'recordings' && options.recording
              ? { recording: options.recording }
              : {}),
          },
        })
      }
    />
  )
}
