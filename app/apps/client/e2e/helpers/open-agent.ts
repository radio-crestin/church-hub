import type { Page } from '@playwright/test'

import {
  LAST_AGENT_KEY,
  LAST_MODE_KEY,
} from '../../src/features/mixing/terminals/constants'
import type { TerminalAgent } from '../../src/features/mixing/terminals/types'

/**
 * Opens Mixing › Agents with none running, so it opens one by itself: the
 * kind (installed, or a shell when none is) and the view as last used here.
 */
export async function openAgent(
  page: Page,
  agent: TerminalAgent,
  mode: 'conversation' | 'terminal' = 'conversation',
  /** Another address the app is at (the desktop window's); default: the server's. */
  origin = '',
): Promise<void> {
  await page.addInitScript(
    (used) => {
      for (const [key, value] of used) localStorage.setItem(key, value)
    },
    [
      [LAST_AGENT_KEY, agent],
      [LAST_MODE_KEY, mode],
    ] as const,
  )
  await page.goto(`${origin}/mixing?view=agents`)
}
