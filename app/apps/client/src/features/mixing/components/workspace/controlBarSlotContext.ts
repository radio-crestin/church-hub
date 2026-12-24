import { createContext } from 'react'

/** The places in the control bar a view puts its own controls (ControlBarPortal); null until the bar is drawn. */
export interface ControlBarSlots {
  /** After the mixer, in all the room there is: what is open in the view (the Agents view's terminals). */
  tabs: HTMLElement | null
  /** On the right, before the bar's own buttons. */
  tools: HTMLElement | null
}

export const ControlBarSlotContext = createContext<ControlBarSlots>({
  tabs: null,
  tools: null,
})
