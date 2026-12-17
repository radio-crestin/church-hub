import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react'

import type { MixComparison } from './useMixDiff'

interface MixComparisonState {
  /** What the Changes view compares now; null when nothing. */
  comparison: MixComparison | null
  compare: (comparison: MixComparison | null) => void
  /** A snapshot picked as A, to compare another with (A/B). */
  sceneA: number | null
  setSceneA: (id: number | null) => void
}

const MixComparisonContext = createContext<MixComparisonState>({
  comparison: null,
  compare: () => undefined,
  sceneA: null,
  setSceneA: () => undefined,
})

/** One comparison for the workspace: the browser, Setup and the Changes view open and show the same one. */
export function MixComparisonProvider({ children }: { children: ReactNode }) {
  const [comparison, compare] = useState<MixComparison | null>(null)
  const [sceneA, setSceneA] = useState<number | null>(null)
  const value = useMemo(
    () => ({ comparison, compare, sceneA, setSceneA }),
    [comparison, sceneA],
  )
  return (
    <MixComparisonContext.Provider value={value}>
      {children}
    </MixComparisonContext.Provider>
  )
}

export function useMixComparison(): MixComparisonState {
  return useContext(MixComparisonContext)
}
