import { createContext } from 'react'

/** The place in the control bar, before the bar's own buttons, for a view's own controls (ControlBarPortal); null until the bar is drawn. */
export const ControlBarSlotContext = createContext<HTMLElement | null>(null)
