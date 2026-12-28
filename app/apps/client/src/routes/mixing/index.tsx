import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import { warmMixingPage } from '~/features/mixing/loaders/warmMixingPage'
import { openedRecordingState } from '~/features/mixing/recordings/utils/openedRecordingState'
import {
  isRoutingFxPart,
  type RoutingFxPart,
} from '~/features/mixing/routing-fx/components/routingFxParts'
import type { MixingView } from '~/features/mixing/types'
import {
  DEFAULT_MIXING_VIEW,
  isMixingView,
} from '~/features/mixing/utils/isMixingView'
import { mixingSettingsPath } from '~/features/mixing/utils/mixingSettingsPages'

interface MixingSearch {
  /** `settings` only in an old link: Mixing's settings are in Settings now. */
  view?: MixingView | 'settings'
  /** The section an old `settings` link names. */
  section?: string
  /** Routing & FX's open section. */
  part?: RoutingFxPart
  /** The virtual mixer the Mixer view shows, by its id; without it, the console or the one last shown. */
  mixer?: string
  /** Recordings' open recording, by its id. */
  recording?: string
  /** Monitor audio, open over the page. */
  monitor?: boolean
  /** Just this page, in a window of its own: no tabs. A link to another page leaves it out, so the tabs are there. */
  alone?: boolean
}

/** A link from before Mixing's settings moved to Settings: its own Settings view, or the console's preferences (now on the mixer's page). */
const isOldSettingsLink = (search: Record<string, unknown>) =>
  search.view === 'settings' || search.part === 'preferences'

export const Route = createFileRoute('/mixing/')({
  // Each key is set, to undefined when it isn't valid: a key left out would
  // keep the raw value the router parsed (an old `view=changes` link).
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    view: isOldSettingsLink(search)
      ? 'settings'
      : isMixingView(search.view)
        ? search.view
        : undefined,
    section:
      search.part === 'preferences'
        ? 'devices'
        : isOldSettingsLink(search)
          ? String(search.section ?? '')
          : undefined,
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
    alone: search.alone === true ? true : undefined,
  }),
  // Views that moved out of Mixing in v0.1.120: their old links still open. Its
  // settings are in Settings now, and the Service view became the Automations page.
  beforeLoad: ({ search, location }) => {
    if (search.view === 'settings')
      throw redirect({ to: mixingSettingsPath(search.section), replace: true })
    if (new URLSearchParams(location.searchStr).get('view') === 'service') {
      throw redirect({ to: '/automations', replace: true })
    }
  },
  component: MixingRoute,
  loader: () => warmMixingPage(),
})

function MixingRoute() {
  const { view: asked, mixer, recording, alone } = Route.useSearch()
  const view = isMixingView(asked) ? asked : DEFAULT_MIXING_VIEW
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <MixingPage
      view={view}
      mixerId={mixer}
      recording={recording}
      isAlone={!!alone}
      onNavigate={(next, options = {}) =>
        navigate({
          search: {
            ...(next === DEFAULT_MIXING_VIEW ? {} : { view: next }),
            ...(next === 'mixer' && options.mixerId
              ? { mixer: options.mixerId }
              : {}),
            ...(next === 'recordings' && options.recording
              ? { recording: options.recording }
              : {}),
            ...(next === view && alone ? { alone } : {}),
          },
          ...(options.recording ? { state: openedRecordingState } : {}),
        })
      }
    />
  )
}
