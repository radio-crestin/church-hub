import type { ReactNode } from 'react'

import { Button } from '~/ui/button'

interface SetupAddButtonProps {
  onClick: () => void
  disabled?: boolean
  testId: string
  children: ReactNode
}

/** A section's add button, on its description's line: a header's raised secondary button, 44 px tall on a phone. */
export function SetupAddButton({
  onClick,
  disabled,
  testId,
  children,
}: SetupAddButtonProps) {
  return (
    <Button
      variant="raised"
      className="h-11 md:h-8"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      {children}
    </Button>
  )
}
