import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'

import type { StripTarget } from '../types'
import { mixTargetKey } from '../utils/mixValueKey'
import { parseStripKey } from '../utils/parseStripKey'

const STORAGE_KEY = 'mixing-selected-strip'

interface MixSelection {
  /** The one selected strip every pane follows; null before any is chosen. */
  selected: StripTarget | null
  /** Its key (`channel:3`), to compare with a strip's. */
  selectedKey: string | null
  select: (target: StripTarget) => void
}

const MixSelectionContext = createContext<MixSelection>({
  selected: null,
  selectedKey: null,
  select: () => undefined,
})

function storedKey(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** One selected strip for the whole workspace (docs/design/mixing.md "Selection"), kept on this device. */
export function MixSelectionProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState(() => parseStripKey(storedKey()))
  const select = useCallback((target: StripTarget) => {
    setSelected(target)
    try {
      localStorage.setItem(STORAGE_KEY, mixTargetKey(target))
    } catch {
      // Storage unavailable: the selection just isn't kept.
    }
  }, [])
  const value = useMemo(
    () => ({
      selected,
      selectedKey: selected ? mixTargetKey(selected) : null,
      select,
    }),
    [selected, select],
  )
  return (
    <MixSelectionContext.Provider value={value}>
      {children}
    </MixSelectionContext.Provider>
  )
}

export function useMixSelection(): MixSelection {
  return useContext(MixSelectionContext)
}
