import type { ComponentType } from 'react'

import { Button } from '~/ui/button/Button'

/** What else can be done with the player's link; dimmed while there is none. */
export function PanelIconButton({
  icon: Icon,
  label,
  onClick,
  testId,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  onClick: (() => void) | undefined
  testId?: string
}) {
  return (
    <Button
      type="button"
      aria-label={label}
      variant="ghost"
      size="icon"
      disabled={!onClick}
      onClick={onClick}
      data-testid={testId}
      className="shrink-0 @max-[360px]:min-w-8 @max-[360px]:touch:min-w-8"
    >
      <Icon className="size-4" />
    </Button>
  )
}
