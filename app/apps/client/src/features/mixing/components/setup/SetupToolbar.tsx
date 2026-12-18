import { type ReactNode, useContext } from 'react'
import { createPortal } from 'react-dom'

import { SetupActionsSlot } from './setupActionsSlot'

interface SetupToolbarProps {
  /** What it filters or switches, on the left (tabs, a filter). */
  children?: ReactNode
  /** Its add buttons: on the description's line when the section has one (SetupActionsSlot), else on the right here. */
  actions: ReactNode
}

/** The row above a Setup section's list: its switches and its add buttons. The section's title is the page's. */
export function SetupToolbar({ children, actions }: SetupToolbarProps) {
  const slot = useContext(SetupActionsSlot)
  if (slot !== undefined)
    return (
      <>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
        {slot && createPortal(actions, slot)}
      </>
    )
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
      <div className="ml-auto flex flex-wrap gap-2">{actions}</div>
    </div>
  )
}
