import { createContext } from 'react'

import type { KeptPage } from '../types'

/** The kept page a component is in; null outside the pages (the layout). */
export const KeptPageContext = createContext<KeptPage | null>(null)
