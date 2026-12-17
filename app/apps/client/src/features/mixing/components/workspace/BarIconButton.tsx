import type { ReactNode } from 'react'

import { HeaderIconButton } from '~/ui/button'
import { useInfo } from '../../hooks/useInfoLine'

interface BarIconButtonProps {
  /** Its name, also its tooltip and info line: "Undo Lead Vox · Fader (Ctrl+Z)". */
  label: string
  /** For a pane toggle: whether it is open. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  testId: string
  children: ReactNode
}

/** A control bar icon button that also explains itself on the info line. */
export function BarIconButton({ label, testId, ...props }: BarIconButtonProps) {
  const infoProps = useInfo(label)
  return (
    <HeaderIconButton
      label={label}
      data-testid={testId}
      {...infoProps}
      {...props}
    />
  )
}
