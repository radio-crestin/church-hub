/** How wide each part of the control bar is, its gap with it; 0: not there. */
export interface BarWidths {
  bar: number
  /** The mixer and its configuration. */
  mixer: number
  /** Mixing's pages, where no sidebar lists them. */
  views: number
  /** The view's own tabs and buttons. */
  tabs: number
  /** What the view adds for a while: Clear solo. */
  tools: number
  /** "AI is mixing", which comes and goes by itself. */
  agent: number
  /** Undo and Redo. */
  history: number
  /** Copy and Paste. */
  clipboard: number
  /** The panels' names. */
  panes: number
  more: number
}

/** In the first row, in the second with the view's tabs, or in More. */
export type BarPlace = 'first' | 'second' | 'more'

export interface BarArrangement {
  /** Mixing's pages take a row of their own over the rest. */
  viewsAbove: boolean
  /** The view's tabs are in a second row. */
  tabsBelow: boolean
  history: BarPlace
  clipboard: BarPlace
  /** Not shown: in More. */
  showsPanes: boolean
  /** Not shown in words: a mark on the Agent panel's name. */
  showsAgent: boolean
}

/**
 * What the bar shows at its width: one row for as long as the view's tabs
 * and Undo fit beside the mixer and the panels, Copy and Paste going to More
 * first; else two, with Undo and what follows beside the tabs. Clear solo
 * never adds a row, as the faders would jump while someone holds one: the
 * panels' names make room for it. An agent at work moves nothing at all.
 * `tabsGrow`: the tabs take what room is left and are never in a second row
 * (the terminals'); `tabs` is then the least they need.
 */
export function arrangeBar(
  widths: BarWidths,
  tabsGrow: boolean,
): BarArrangement {
  const { views, tabs, tools, history, clipboard, panes } = widths
  const row = widths.bar - widths.mixer - widths.more
  const viewsAbove = views + tabs + history + panes > row
  const beside = row - (viewsAbove ? 0 : views)
  const tabsBelow = !tabsGrow && tabs + history + panes > beside
  const inFirst = tabsBelow ? 0 : tabs
  const showsPanes = inFirst + tools + panes <= beside
  const first = beside - inFirst - tools - (showsPanes ? panes : 0)

  const place = (width: number, taken: number): BarPlace => {
    if (tabsBelow && tabs + taken + width <= widths.bar) return 'second'
    return taken + width <= first ? 'first' : 'more'
  }
  const historyPlace = place(history, 0)
  // Beside Undo, or in More.
  const beyond = place(clipboard, history)
  const clipboardPlace = beyond === historyPlace ? beyond : 'more'
  const taken =
    (historyPlace === 'first' ? history : 0) +
    (clipboardPlace === 'first' ? clipboard : 0)
  return {
    viewsAbove,
    tabsBelow,
    history: historyPlace,
    clipboard: clipboardPlace,
    showsPanes,
    showsAgent:
      (tabsBelow || clipboardPlace !== 'more' || clipboard === 0) &&
      taken + widths.agent <= first,
  }
}
