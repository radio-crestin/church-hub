import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import { warmMixingPage } from '~/features/mixing/loaders/warmMixingPage'
import {
  isRoutingFxPart,
  type RoutingFxPart,
} from '~/features/mixing/routing-fx/components/routingFxParts'
import type { MixingView, StreamPlace } from '~/features/mixing/types'
import {
  DEFAULT_MIXING_VIEW,
  isMixingView,
} from '~/features/mixing/utils/isMixingView'
import {
  layerFromParam,
  layerToParam,
} from '~/features/mixing/utils/layerParam'
import { mixingSettingsPath } from '~/features/mixing/utils/mixingSettingsPages'

interface MixingSearch {
  /** `settings` only in an old link: Mixing's settings are in Settings now. */
  view?: MixingView | 'settings'
  /** The mix open in the Service view: `default`, `scene:<name>`, `song:<id>`. */
  layer?: string
  /** The section an old `settings` link names. */
  section?: string
  /** Routing & FX's open section. */
  part?: RoutingFxPart
  /** Stream's place opened full width: the broadcast mix's desk. */
  place?: StreamPlace
}

/** A link from before Mixing's settings moved to Settings: its own Settings view, or the console's preferences (now on the mixer's page). */
const isOldSettingsLink = (search: Record<string, unknown>) =>
  search.view === 'settings' || search.part === 'preferences'

export const Route = createFileRoute('/mixing/')({
  // An old link to Mixing's own settings opens their page in Settings.
  beforeLoad: ({ search }) => {
    if (search.view === 'settings')
      throw redirect({ to: mixingSettingsPath(search.section), replace: true })
  },
  // Each key is set, to undefined when it isn't valid: a key left out would
  // keep the raw value the router parsed (an old `view=changes` link).
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    view: isOldSettingsLink(search)
      ? 'settings'
      : isMixingView(search.view)
        ? search.view
        : undefined,
    layer: layerFromParam(search.layer) ? String(search.layer) : undefined,
    section:
      search.part === 'preferences'
        ? 'devices'
        : isOldSettingsLink(search)
          ? String(search.section ?? '')
          : undefined,
    part: isRoutingFxPart(search.part) ? search.part : undefined,
    place:
      search.view === 'stream' && search.place === 'broadcast'
        ? 'broadcast'
        : undefined,
  }),
  component: MixingRoute,
  loader: () => warmMixingPage(),
})

function MixingRoute() {
  const { view, layer, place } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      view={isMixingView(view) ? view : DEFAULT_MIXING_VIEW}
      layer={layerFromParam(layer)}
      place={place}
      onNavigate={(next, options = {}) =>
        navigate({
          search: {
            ...(next === DEFAULT_MIXING_VIEW ? {} : { view: next }),
            ...(options.layer ? { layer: layerToParam(options.layer) } : {}),
            ...(next === 'stream' && options.place
              ? { place: options.place }
              : {}),
          },
        })
      }
    />
  )
}
