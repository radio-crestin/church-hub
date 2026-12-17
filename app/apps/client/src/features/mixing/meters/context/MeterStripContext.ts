import { createContext, useContext } from 'react'

/**
 * The strip whose meters the Detail pane shows (its console path, e.g.
 * `ch/01`); null when the selection has none (a DCA).
 */
export const MeterStripContext = createContext<string | null>(null)

export const useMeterStrip = () => useContext(MeterStripContext)
