import type { ReactNode } from 'react'

/** One row of a context menu, or a row that opens a submenu. */
export interface ContextMenuItem {
  id: string
  label: string
  icon?: ReactNode
  /** Keyboard shortcut that does the same thing, shown as a keycap. */
  shortcut?: string
  onSelect?: () => void
  /** A choice among several (a section, a program): ticked when it holds. */
  checked?: boolean
  /** `checked` is an on/off setting of its own, not one choice among several; its tick takes the icon's place. */
  toggle?: boolean
  disabled?: boolean
  /** Rows shown beside this one; the row itself then only opens them. */
  submenu?: ContextMenuItem[]
  /** Draws a hairline above the row, to group related actions. */
  separatorBefore?: boolean
  testId?: string
}

/** Where a context menu opens, in viewport coordinates. */
export interface MenuPoint {
  x: number
  y: number
}
