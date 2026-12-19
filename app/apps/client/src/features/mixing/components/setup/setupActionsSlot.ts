import { createContext } from 'react'

/**
 * Where a section's add buttons go: the element in its header, right of its title
 * (null until it is drawn), or undefined when the section has none and its
 * toolbar keeps them.
 */
export const SetupActionsSlot = createContext<HTMLElement | null | undefined>(
  undefined,
)
