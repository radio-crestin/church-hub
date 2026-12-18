import { release } from 'node:os'

import type { WindowsPty } from '../types'

/**
 * On Windows, ConPTY and its build (from `10.0.<build>`), so xterm.js draws
 * reflow and wrapping as ConPTY does; null elsewhere (AI Mixing's windows_pty).
 */
export function windowsPty(): WindowsPty | null {
  if (process.platform !== 'win32') return null
  const build = Number(release().split('.')[2])
  return { backend: 'conpty', buildNumber: Number.isFinite(build) ? build : 0 }
}
