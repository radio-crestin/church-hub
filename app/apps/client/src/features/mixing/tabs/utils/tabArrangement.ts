import type { MixingView } from '../../types'
import { DEFAULT_MIXING_VIEW, MIXING_VIEWS } from '../../utils/isMixingView'

/** Mixer's tabs as this device has them: their order, and the ones hidden. */
export interface TabArrangement {
  order: MixingView[]
  hidden: MixingView[]
}

export const FIRST_ARRANGEMENT: TabArrangement = {
  order: MIXING_VIEWS,
  hidden: [],
}

/** The page Mixer opens on can be moved, never hidden. */
export const canHideTab = (view: MixingView) => view !== DEFAULT_MIXING_VIEW

const viewsIn = (raw: unknown): MixingView[] =>
  Array.isArray(raw)
    ? MIXING_VIEWS.filter((view) => raw.includes(view)).sort(
        (a, b) => raw.indexOf(a) - raw.indexOf(b),
      )
    : []

/** What was stored, as every tab once: one that is gone since is left out, a new one comes last. */
export function parseTabArrangement(raw: unknown): TabArrangement {
  const { order, hidden } = (raw ?? {}) as Record<string, unknown>
  const known = viewsIn(order)
  return {
    order: [...known, ...MIXING_VIEWS.filter((view) => !known.includes(view))],
    hidden: viewsIn(hidden).filter(canHideTab),
  }
}

/** The tab in the place of another one, the rest in their order. */
export function moveTab(
  arrangement: TabArrangement,
  view: MixingView,
  to: MixingView,
): TabArrangement {
  const at = arrangement.order.indexOf(to)
  const order = arrangement.order.filter((other) => other !== view)
  order.splice(at, 0, view)
  return { ...arrangement, order }
}

export function setTabHidden(
  arrangement: TabArrangement,
  view: MixingView,
  isHidden: boolean,
): TabArrangement {
  const others = arrangement.hidden.filter((other) => other !== view)
  return {
    ...arrangement,
    hidden: isHidden && canHideTab(view) ? [...others, view] : others,
  }
}

/** Whether the tabs are as they were before anyone arranged them. */
export const isFirstArrangement = ({ order, hidden }: TabArrangement) =>
  hidden.length === 0 && order.every((view, at) => view === MIXING_VIEWS[at])
