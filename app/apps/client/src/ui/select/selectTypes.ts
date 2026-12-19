import type { ReactNode } from 'react'

export type SelectValue = string | number

export interface SelectOption<T extends SelectValue = string> {
  value: T
  label: string
  /** A quieter second line under the label. */
  description?: string
  /** A quiet short tag at the row's end (a code, a count); search finds it too. */
  hint?: string
  icon?: ReactNode
  /** After the label, e.g. how many wait (CountBadge). */
  badge?: ReactNode
  disabled?: boolean
  /** Options sharing a group are listed together under its name. */
  group?: string
}

/** A row the keyboard can land on: an option, or "Create “…”". */
export type SelectItem<T extends SelectValue> =
  | { kind: 'option'; option: SelectOption<T> }
  | { kind: 'create'; name: string }
