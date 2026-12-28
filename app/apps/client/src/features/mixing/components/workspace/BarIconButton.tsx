import type { ReactNode } from 'react'

import { HeaderIconButton } from '~/ui/button'

interface BarIconButtonProps {
  /** Its name, also its tooltip: "Undo Lead Vox · Fader (Ctrl+Z)". */
  label: string
  /** For a pane toggle: whether it is open. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  testId: string
  children: ReactNode
}

/** A control bar icon button with a test id. */
export function BarIconButton({ label, testId, ...props }: BarIconButtonProps) {
  return (
    <HeaderIconButton
      label={label}
      data-testid={testId}
      className="touch:min-h-11 touch:min-w-11"
      {...props}
    />
  )
}
