import type { MixingPane } from '../../types'

/** With Ctrl/Cmd+Alt, the key that shows or hides each pane beside the faders. */
export const PANE_KEYS = {
  detail: 'd',
  changes: 'c',
  agent: 'a',
} satisfies Partial<Record<MixingPane, string>>
