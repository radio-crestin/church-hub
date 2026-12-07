import { createContext, useContext } from 'react'

import type { Strings } from '../i18n/strings'
import type { Downloads } from '../release/pickDownloads'
import type { Locale } from '../site'

/** What every part of the page is rendered with. */
export interface PageData {
  locale: Locale
  strings: Strings
  downloads: Downloads
  /** The hashed URL of a file under src/assets (`screenshots/ro/…`). */
  asset: (path: string) => string
}

const PageContext = createContext<PageData | undefined>(undefined)

export const PageProvider = PageContext.Provider

export function usePage(): PageData {
  const page = useContext(PageContext)
  if (!page) throw new Error('usePage outside PageProvider')
  return page
}
