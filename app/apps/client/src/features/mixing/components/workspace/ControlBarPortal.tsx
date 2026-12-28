import { type ReactNode, useContext } from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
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
  return slot ? createPagePortal(children, slot) : null
}
