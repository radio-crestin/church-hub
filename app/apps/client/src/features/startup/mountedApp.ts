import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'

let root: Root | null = null
let drawn: ReactNode = null

export const isAppMounted = (): boolean => root !== null

/** Draws the app in the page, once. */
export function mountApp(app: ReactNode): void {
  const element = document.getElementById('app')
  if (!element || root || element.innerHTML) return
  drawn = app
  root = createRoot(element)
  root.render(app)
}

/**
 * Takes the app off the page, nothing of it running while `meanwhile`
 * does, then draws it anew.
 */
export async function remountApp(
  meanwhile: () => Promise<void>,
): Promise<void> {
  const mounted = root
  if (!mounted) return meanwhile()
  flushSync(() => mounted.render(null))
  try {
    await meanwhile()
  } finally {
    mounted.render(drawn)
  }
}
