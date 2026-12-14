import { createContext, type ReactNode, useContext } from 'react'

/**
 * What the app puts in every page header beside the page's own actions (the
 * music playing), set once by the app layout.
 */
export const PageHeaderExtrasContext = createContext<ReactNode>(null)

/** The app's own header controls, first in a page header's actions row. */
export function PageHeaderExtras() {
  return <>{useContext(PageHeaderExtrasContext)}</>
}
