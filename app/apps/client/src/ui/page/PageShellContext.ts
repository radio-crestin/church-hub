import { createContext, type ReactNode } from 'react'

/**
 * What a page's shell adds to the header of the page inside it: Settings
 * gives its pages the way back to the page above them, and learns whether
 * the page drew a header of its own (else it draws one with the page's name).
 */
export interface PageShell {
  back?: ReactNode
  /** Called when a header mounts; returns the call for when it unmounts. */
  onHeaderMount?: () => () => void
}

export const PageShellContext = createContext<PageShell | null>(null)
