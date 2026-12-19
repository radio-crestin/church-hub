import { type ReactNode, useContext } from 'react'
import { createPortal } from 'react-dom'

import { ControlBarSlotContext } from './controlBarSlotContext'

/** Draws a view's tools in the control bar, left of its own buttons, so they take no row of the view's height. */
export function ControlBarPortal({ children }: { children: ReactNode }) {
  const slot = useContext(ControlBarSlotContext)
  return slot ? createPortal(children, slot) : null
}
