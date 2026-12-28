/** How wide each part of the control bar is, its gap with it; 0: not there. */
export interface BarWidths {
  bar: number
  /** The mixer and its configuration. */
  mixer: number
  /** Undo and Redo. */
  history: number
  /** Copy and Paste. */
  clipboard: number
  /** The panels at the right. */
  panes: number
  /** Listen, which always stays. */
  listen: number
  more: number
}

export interface BarArrangement {
  /** Each, when not shown, is in More. */
  showsHistory: boolean
  showsClipboard: boolean
  showsPanes: boolean
}

/**
 * What the bar shows at its width, in one row: Copy and Paste go in More
 * first, then the panels, Undo and Redo last.
 */
export function arrangeBar(widths: BarWidths): BarArrangement {
  const { history, clipboard, panes } = widths
  const free = widths.bar - widths.mixer - widths.listen - widths.more
  return {
    showsHistory: history <= free,
    showsPanes: history + panes <= free,
    showsClipboard: history + panes + clipboard <= free,
  }
}
