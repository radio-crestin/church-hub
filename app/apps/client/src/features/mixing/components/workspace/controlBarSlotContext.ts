import { createContext } from 'react'

/** The place in the control bar a view puts its own tools (ControlBarPortal); null until the bar is drawn. */
export const ControlBarSlotContext = createContext<HTMLElement | null>(null)
