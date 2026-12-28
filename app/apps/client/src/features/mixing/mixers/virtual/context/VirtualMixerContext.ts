import { createContext, useContext } from 'react'

/** The virtual mixer the desk around shows, by its id; null: the one that plays. */
export const VirtualMixerContext = createContext<string | null>(null)

/** What to give a broadcast tool so it reads and changes this desk's virtual mixer. */
export function useVirtualMixerArg(): { mixer?: string } {
  const mixer = useContext(VirtualMixerContext)
  return mixer === null ? {} : { mixer }
}
