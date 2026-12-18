import type { MixingPane } from '../../types'

/** With Ctrl/Cmd+Alt, the key that shows or hides each pane (Ableton's Ctrl+Alt+B for the browser). */
export const PANE_KEYS: Record<MixingPane, string> = {
  browser: 'b',
  detail: 'd',
  changes: 'c',
  agent: 'a',
  recordings: 'r',
}
