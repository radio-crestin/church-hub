import { useCallback, useState } from 'react'

import { createLogger } from '~/utils/logger'
import type { MixingPane, MixingView } from '../types'

const STORAGE_KEY = 'mixing-panes'
const logger = createLogger('app:mixing')

export type PaneLayout = Record<MixingPane, boolean>

/** What each view opens with: the browser beside the service, the device chain under the desk. */
const DEFAULTS: Record<MixingView, PaneLayout> = {
  service: { browser: true, detail: false, agent: false },
  mixer: { browser: false, detail: true, agent: false },
  timeline: { browser: false, detail: false, agent: false },
  room: { browser: false, detail: false, agent: false },
  stream: { browser: false, detail: false, agent: false },
  setup: { browser: false, detail: false, agent: false },
}

/** On a phone or a narrow window a pane is a sheet over the view: none opens by itself. */
const CLOSED: PaneLayout = { browser: false, detail: false, agent: false }

/** Only the panes someone opened or closed, per view: a default is never stored, so it never leaks to another width. */
type Toggled = Partial<Record<MixingView, Partial<PaneLayout>>>

function readStored(): Toggled {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? (parsed as Toggled) : {}
  } catch (error) {
    logger.warn('Reading the mixing panes failed', { error: String(error) })
    return {}
  }
}

function writeStored(toggled: Toggled): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toggled))
  } catch (error) {
    // Storage unavailable: the layout just isn't kept.
    logger.warn('Saving the mixing panes failed', { error: String(error) })
  }
}

const withPane = (
  toggled: Toggled,
  view: MixingView,
  pane: MixingPane,
  open: boolean,
): Toggled => ({ ...toggled, [view]: { ...toggled[view], [pane]: open } })

/**
 * The panes open in a view. `isWide`: panes sit beside the view and are
 * remembered per view on this device. Narrower, a pane is a sheet: it stays
 * open only until the page is left.
 */
export function usePaneLayout(view: MixingView, isWide: boolean) {
  const [stored, setStored] = useState(readStored)
  const [sheets, setSheets] = useState<Toggled>({})
  const layout: PaneLayout = isWide
    ? { ...DEFAULTS[view], ...stored[view] }
    : { ...CLOSED, ...sheets[view] }

  const toggle = useCallback(
    (pane: MixingPane, open?: boolean) => {
      const flip = (base: PaneLayout) => (current: Toggled) =>
        withPane(
          current,
          view,
          pane,
          open ?? !{ ...base, ...current[view] }[pane],
        )
      if (!isWide) {
        setSheets(flip(CLOSED))
        return
      }
      setStored((current) => {
        const toggled = flip(DEFAULTS[view])(current)
        writeStored(toggled)
        return toggled
      })
    },
    [view, isWide],
  )

  return { layout, toggle }
}
