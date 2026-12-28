import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import { warmMixingPage } from '~/features/mixing/loaders/warmMixingPage'
import { openedRecordingState } from '~/features/mixing/recordings/utils/openedRecordingState'
import {
  isRoutingFxPart,
  type RoutingFxPart,
} from '~/features/mixing/routing-fx/components/routingFxParts'
import type { MixingView, SetupSection } from '~/features/mixing/types'
import {
  DEFAULT_MIXING_VIEW,
  isMixingView,
} from '~/features/mixing/utils/isMixingView'
import { isSetupSection } from '~/features/mixing/utils/isSetupSection'

interface MixingSearch {
  view?: MixingView
  /** Setup's open section. */
  section?: SetupSection
  /** Routing & FX's open section. */
  part?: RoutingFxPart
  /** The virtual mixer the Mixer view shows, by its id; without it, the console or the one last shown. */
  mixer?: string
  /** Recordings' open recording, by its id. */
  recording?: string
  /** Monitor audio, open over the page. */
  monitor?: boolean
}

export const Route = createFileRoute('/mixing/')({
  // Each key is set, to undefined when it isn't valid: a key left out would
  // keep the raw value the router parsed (an old `view=changes` link).
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    view: isMixingView(search.view) ? search.view : undefined,
    section: isSetupSection(search.section) ? search.section : undefined,
    part: isRoutingFxPart(search.part) ? search.part : undefined,
    mixer:
      typeof search.mixer === 'string' && search.mixer
        ? search.mixer
        : undefined,
    recording:
      search.view === 'recordings' && typeof search.recording === 'string'
        ? search.recording
        : undefined,
    monitor: search.monitor === true ? true : undefined,
  }),
  // The Service view became the Automations page (v0.1.120): its old links still open.
  beforeLoad: ({ location }) => {
    if (new URLSearchParams(location.searchStr).get('view') === 'service') {
      throw redirect({ to: '/automations', replace: true })
    }
  },
  component: MixingRoute,
  loader: () => warmMixingPage(),
})

function MixingRoute() {
  const {
    view = DEFAULT_MIXING_VIEW,
    section,
    mixer,
    recording,
  } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      view={view}
      section={section}
      mixerId={mixer}
      recording={recording}
      onNavigate={(next, options = {}) =>
        navigate({
          search: {
            ...(next === DEFAULT_MIXING_VIEW ? {} : { view: next }),
            ...(next === 'settings' && options.section
              ? { section: options.section }
              : {}),
            ...(next === 'mixer' && options.mixerId
              ? { mixer: options.mixerId }
              : {}),
            ...(next === 'recordings' && options.recording
              ? { recording: options.recording }
              : {}),
          },
          ...(options.recording ? { state: openedRecordingState } : {}),
        })
      }
    />
  )
}
