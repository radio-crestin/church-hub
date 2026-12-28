/** How wide each part of the control bar is, its gap with it; 0: not there. */
export interface BarWidths {
  bar: number
  /** The mixer and its configuration. */
  mixer: number
  /** Mixing's pages, where no sidebar lists them. */
  views: number
  /** The view's own tabs and buttons. */
  tabs: number
  /** What comes and goes by itself: "AI is mixing", Clear solo. */
  notices: number
  /** Undo and Redo. */
  history: number
  /** Copy and Paste. */
  clipboard: number
  /** The panels' names. */
  panes: number
  more: number
}

export interface BarArrangement {
  /** Mixing's pages take a row of their own over the rest. */
  viewsAbove: boolean
  /** The view's tabs take a row of their own under the rest. */
  tabsBelow: boolean
  /** Not shown: in More. */
  showsHistory: boolean
  showsClipboard: boolean
  showsPanes: boolean
}

/**
 * What the bar shows at its width: one row for as long as the view's tabs
 * and Undo fit beside the mixer and the panels. What doesn't fit is in More:
 * Copy and Paste first, then Undo and Redo, the panels at the last. A notice
 * never moves the tabs to another row: the faders would jump while someone
 * holds one. `tabsGrow`: the tabs take what room is left and are never
 * under the rest (the terminals'); `tabs` is then the least they need.
 */
export function arrangeBar(
  widths: BarWidths,
  tabsGrow: boolean,
): BarArrangement {
  const { views, tabs, history, clipboard, panes } = widths
  const row = widths.bar - widths.mixer - widths.more
  const viewsAbove = views + tabs + history + panes > row
  const beside = row - (viewsAbove ? 0 : views)
  const showsPanes = panes + (tabsGrow ? tabs : 0) <= beside
  const withPanes = beside - (showsPanes ? panes : 0)
  const tabsBelow = !tabsGrow && tabs + history > withPanes
  const left = withPanes - (tabsBelow ? 0 : tabs) - widths.notices
  const showsHistory = history <= left
  return {
    viewsAbove,
    tabsBelow,
    showsHistory,
    showsClipboard: showsHistory && history + clipboard <= left,
    showsPanes,
  }
}
