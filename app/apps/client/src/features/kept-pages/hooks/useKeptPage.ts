import { useContext } from 'react'

import { KeptPageContext } from '../context/KeptPageContext'
import type { KeptPage } from '../types'

/** The kept page a component is in; null outside the pages (the layout). */
export function useKeptPage(): KeptPage | null {
  return useContext(KeptPageContext)
}
