import { createMemoryHistory, type RouterHistory } from '@tanstack/react-router'

import { isDemoPage } from '../demoPaths'

let initialPath: string | null = null

/** The page the demo's app opens on (before the router loads). */
export function openDemoAt(path: string): void {
  initialPath = path
}

/**
 * The demo's history: in memory, so its address stays `/demo` (a reload is
 * the demo again, from the start) while the app moves between its pages.
 * The phone app's demo has its router before its first page is known: it
 * opens on the home page. Undefined anywhere else: the browser's own.
 */
export function demoHistory(): RouterHistory | undefined {
  const path = initialPath ?? (isDemoPage() ? '/' : null)
  return path ? createMemoryHistory({ initialEntries: [path] }) : undefined
}
