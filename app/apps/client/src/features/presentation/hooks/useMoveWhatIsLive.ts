import { createContext, useContext } from 'react'

import { type LiveProgramSteps, useMoveLive } from './useMoveLive'

/** The live program's steps, as AppLayout follows them (null when none). */
export const LiveProgramContext = createContext<LiveProgramSteps | null>(null)

/**
 * Moves whatever is on the screens, from any page, exactly as the control
 * room's previous and next do (useMoveLive with the live program).
 */
export function useMoveWhatIsLive() {
  return useMoveLive(useContext(LiveProgramContext))
}
