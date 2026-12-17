import { useCallback, useState } from 'react'

import type { MixingPane, MixingView } from '../types'

const STORAGE_KEY = 'mixing-panes'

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

type Stored = Partial<Record<MixingView, Partial<PaneLayout>>>

function readStored(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? (parsed as Stored) : {}
  } catch {
    return {}
  }
}

/** The panes open in a view, remembered per view on this device; `isWide`: panes sit beside the view. */
export function usePaneLayout(view: MixingView, isWide: boolean) {
  const [stored, setStored] = useState(readStored)
  const defaults = isWide ? DEFAULTS[view] : CLOSED
  const layout: PaneLayout = { ...defaults, ...stored[view] }

  const toggle = useCallback(
    (pane: MixingPane, open?: boolean) => {
      setStored((current) => {
        const was = { ...defaults, ...current[view] }
        const next = {
          ...current,
          [view]: { ...was, [pane]: open ?? !was[pane] },
        }
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        } catch {
          // Storage unavailable: the layout just isn't kept.
        }
        return next
      })
    },
    [view, defaults],
  )

  return { layout, toggle }
}
