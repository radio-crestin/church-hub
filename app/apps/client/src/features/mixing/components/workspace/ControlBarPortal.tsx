import { type ReactNode, useContext } from 'react'
import { createPortal } from 'react-dom'

import {
  ControlBarSlotContext,
  type ControlBarSlots,
} from './controlBarSlotContext'

interface ControlBarPortalProps {
  place?: keyof ControlBarSlots
  children: ReactNode
}

/** Draws a view's own controls in the control bar, so they take no row of the view's height. */
export function ControlBarPortal({
  place = 'tools',
  children,
}: ControlBarPortalProps) {
  const slot = useContext(ControlBarSlotContext)[place]
  return slot ? createPortal(children, slot) : null
}
