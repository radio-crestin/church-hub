import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'

import { MixingPage } from '~/features/mixing'
import { warmMixingPage } from '~/features/mixing/loaders/warmMixingPage'
import { openedRecordingState } from '~/features/mixing/recordings/utils/openedRecordingState'
import type { MixerDialog, MixingView } from '~/features/mixing/types'
import { formerMixingPlace } from '~/features/mixing/utils/formerMixingPlace'
import {
  DEFAULT_MIXING_VIEW,
  isMixingView,
} from '~/features/mixing/utils/isMixingView'
import { STRIP_TABS, type StripTab } from '~/features/mixing/utils/stripTabs'

const DIALOGS: MixerDialog[] = ['meters', 'snapshots', 'configuration']

interface MixingSearch {
  /** The open tab; the faders without it. */
  view?: MixingView
  /** The virtual mixer the faders are of, by its id; without it, the console or the one last shown. */
  mixer?: string
  /** Which of the console's strips a link asks for: the desk goes to that tab. */
  strips?: StripTab
  /** Recordings' open recording, by its id. */
  recording?: string
  /** Listen, open over the page. */
  monitor?: boolean
  /** What is open over the faders. */
  dialog?: MixerDialog
  /** Just this page, in a window of its own: no tabs. A link to another page leaves it out, so the tabs are there. */
  alone?: boolean
}

export const Route = createFileRoute('/mixing/')({
  // Each key is set, to undefined when it isn't valid: a key left out would
  // keep the raw value the router parsed (an old `view=changes` link).
  validateSearch: (search: Record<string, unknown>): MixingSearch => ({
    view: isMixingView(search.view) ? search.view : undefined,
    mixer:
      typeof search.mixer === 'string' && search.mixer
        ? search.mixer
        : undefined,
    strips: STRIP_TABS.find((tab) => tab === search.strips),
    recording:
      search.view === 'recordings' && typeof search.recording === 'string'
        ? search.recording
        : undefined,
    monitor: search.monitor === true ? true : undefined,
    dialog: DIALOGS.find((dialog) => dialog === search.dialog),
    alone: search.alone === true ? true : undefined,
  }),
  // A saved link to one of the pages Mixing had besides its tabs.
  beforeLoad: ({ location }) => {
    const place = formerMixingPlace(location.searchStr)
    if (place) throw redirect({ ...place, replace: true })
  },
  component: MixingRoute,
  loader: () => warmMixingPage(),
})

function MixingRoute() {
  const { view = DEFAULT_MIXING_VIEW, ...search } = Route.useSearch()
  const { mixer, recording, alone } = search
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
