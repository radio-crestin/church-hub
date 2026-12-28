/** How wide each part of the control bar is, its gap with it; 0: not there. */
export interface BarWidths {
  bar: number
  /** The mixer and its configuration. */
  mixer: number
  /** Mixing's pages, where no sidebar lists them. */
  views: number
  /** The least the open terminals' tabs need. */
  tabs: number
  /** What the view adds for a while: Clear solo. */
  tools: number
  /** Undo and Redo. */
  history: number
  /** Copy and Paste. */
  clipboard: number
  /** The panels used often. */
  panes: number
  more: number
}

export interface BarArrangement {
  /** Mixing's pages take a row of their own over the rest. */
  viewsAbove: boolean
  /** The open terminals take a row of their own under the rest. */
  tabsBelow: boolean
  /** Each, when not shown, is in More. */
  showsHistory: boolean
  showsClipboard: boolean
  showsPanes: boolean
}

/**
 * What the bar shows at its width, in one row but for the pages and the open
 * terminals where they don't fit: Copy and Paste go in More first, then the
 * panels, Undo and Redo last. Clear solo comes and goes without a row of its own, as
 * the faders would jump while someone holds one.
 */
export function arrangeBar(widths: BarWidths): BarArrangement {
  const { views, tabs, tools, history, clipboard, panes } = widths
  const row = widths.bar - widths.mixer - widths.more
  const viewsAbove = views + tabs + history + panes > row
  const beside = row - (viewsAbove ? 0 : views) - tools
  const tabsBelow = tabs > beside
  const free = beside - (tabsBelow ? 0 : tabs)
  return {
    viewsAbove,
    tabsBelow,
    showsHistory: history <= free,
    showsPanes: history + panes <= free,
    showsClipboard: history + panes + clipboard <= free,
  }
}
