import { createMemoryHistory, type RouterHistory } from '@tanstack/react-router'

let initialPath: string | null = null

/** The page the demo's app opens on (before the router loads). */
export function openDemoAt(path: string): void {
  initialPath = path
}

/**
 * The demo's history: in memory, so its address stays `/demo` (a reload is
 * the demo again, from the start) while the app moves between its pages.
 * Undefined anywhere else: the browser's own.
 */
export function demoHistory(): RouterHistory | undefined {
  return initialPath
    ? createMemoryHistory({ initialEntries: [initialPath] })
    : undefined
}
