import { createContext, type ReactNode, useContext } from 'react'

import { usePaneLayout } from './usePaneLayout'
import type { MixingView } from '../types'

type MixingPanes = ReturnType<typeof usePaneLayout>

const MixingPanesContext = createContext<MixingPanes | null>(null)

interface MixingPanesProviderProps {
  view: MixingView
  isWide: boolean
  children: ReactNode
}

/** The workspace's panes, for the page and for what opens one from inside a view (a snapshot opening Changes). */
export function MixingPanesProvider({
  view,
  isWide,
  children,
}: MixingPanesProviderProps) {
  const panes = usePaneLayout(view, isWide)
  return (
    <MixingPanesContext.Provider value={panes}>
      {children}
    </MixingPanesContext.Provider>
  )
}

export function useMixingPanes(): MixingPanes {
  const panes = useContext(MixingPanesContext)
  if (!panes) throw new Error('useMixingPanes needs a MixingPanesProvider')
  return panes
}
